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
  WALLET_CARD_THEMES,
  WalletCurrencyCardStack,
} from './WalletCurrencyCardStack';
import { soundEngine } from '../game/audio';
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
  MASKED_BALANCE_TEXT,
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
  hideBalancesDefault = false,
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
  const [selectedCardId, setSelectedCardId] = useState<WalletCurrencyId>('RESPITE');
  const [copiedAddress, setCopiedAddress] = useState<boolean>(false);
  const [activeReviewTxId, setActiveReviewTxId] = useState<string | null>(null);
  const [isSendDrawerOpen, setIsSendDrawerOpen] = useState<boolean>(false);
  const [isDepositDrawerOpen, setIsDepositDrawerOpen] = useState<boolean>(false);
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
      return buildSolanaPayQrDataUri(uri, { sizePx: 260, quietZone: 2 });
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

  const totalPortfolioUsd = useMemo(
    () =>
      Math.max(0, solBalance * effectiveSolUsdPrice) +
      Math.max(0, respiteToUsd(respiteBalance)) +
      Math.max(0, usdcBalance),
    [solBalance, effectiveSolUsdPrice, respiteBalance, usdcBalance],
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
    ? 'relative w-full h-full flex-1 flex flex-col bg-[#0d1217] border-t border-white/[0.10] text-[#dfe5ec] overflow-hidden min-h-0'
    : 'relative flex-1 flex flex-col rounded-[28px] bg-[#0d1217] border border-white/[0.12] shadow-[0_24px_64px_rgba(0,0,0,0.7)] text-[#dfe5ec] overflow-hidden min-h-0';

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
          <div className="flex items-center justify-between gap-2 border-b border-white/[0.09] bg-[#13191f] shrink-0 px-4 py-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-[#dfe5ec]">
              <Lock className="w-3.5 h-3.5 text-[#5cce14]" aria-hidden="true" />
              <span>Cerria Wallet</span>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiCancel();
                onClose();
              }}
              aria-label="Close Wallet"
              className="w-7 h-7 rounded-lg bg-[#19212a] hover:bg-white/10 border border-white/[0.12] text-[#8796a6] hover:text-[#dfe5ec] flex items-center justify-center transition-colors cursor-pointer"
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
              <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-md bg-[#13191f] border border-white/[0.16] flex items-center justify-center shadow">
                <Lock className="w-2.5 h-2.5 text-[#5cce14]" aria-hidden="true" />
              </span>
            </div>
            <div>
              <h2 className="text-sm font-bold tracking-tight text-[#dfe5ec]">{title}</h2>
              <p className="text-[10.5px] text-[#8796a6] leading-snug mt-0.5">{subtitle}</p>
            </div>
            {activePendingCount > 0 && hasPin && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#261f12] border border-[#f5b13d]/40 text-[10px] font-semibold text-[#f7d08a]">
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
                        ? 'bg-[#5cce14] border-[#a9e87e] scale-115 shadow-[0_0_12px_rgba(92,206,20,0.65)]'
                        : isOptionalSlot
                          ? 'bg-[#0a0e12] border-white/[0.12]'
                          : 'bg-[#13191f] border-white/[0.24]'
                    }`}
                  />
                );
              })}
            </div>

            {pinError && (
              <div
                role="alert"
                className="px-3 py-1 rounded-lg bg-[#2a1419] border border-[#f0616d]/40 text-[10.5px] font-medium text-[#f7a8b0] text-center"
              >
                {pinError}
              </div>
            )}
          </div>

          {/* Solid Matte Obsidian Keypad */}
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
                className="w-[50px] h-[50px] rounded-full bg-[#13191f] hover:bg-[#19212a] active:scale-92 border border-white/[0.12] text-lg font-bold font-mono text-[#dfe5ec] flex items-center justify-center transition-all cursor-pointer disabled:opacity-50"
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
              className="w-[50px] h-[50px] rounded-full bg-[#0a0e12] hover:bg-[#13191f] active:scale-92 border border-white/[0.10] text-[11px] font-semibold text-[#8796a6] hover:text-[#dfe5ec] flex items-center justify-center transition-all cursor-pointer disabled:opacity-40"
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
              className="w-[50px] h-[50px] rounded-full bg-[#13191f] hover:bg-[#19212a] active:scale-92 border border-white/[0.12] text-lg font-bold font-mono text-[#dfe5ec] flex items-center justify-center transition-all cursor-pointer disabled:opacity-50"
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
              className="w-[50px] h-[50px] rounded-full bg-[#0a0e12] hover:bg-[#13191f] active:scale-92 border border-white/[0.10] text-[#8796a6] hover:text-[#dfe5ec] flex items-center justify-center transition-all cursor-pointer disabled:opacity-40"
            >
              <Delete className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* Compact Obsidian Session Selector + Unlock CTA */}
          <div className="w-full max-w-[244px] space-y-2">
            {pinStep !== 'create' && (
              <div className="flex items-center justify-center gap-1.5 text-[10.5px] text-[#becbda] select-none">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={keepSessionUnlocked}
                    onChange={(e) => {
                      soundEngine.playSoftTap();
                      setKeepSessionUnlocked(e.target.checked);
                    }}
                    className="w-3.5 h-3.5 rounded accent-[#5cce14] cursor-pointer"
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
                  className="px-2 py-0.5 rounded-lg bg-[#13191f] border border-white/[0.12] text-[10.5px] font-semibold text-[#dfe5ec] outline-none cursor-pointer disabled:opacity-45"
                >
                  {WALLET_PIN_SESSION_DURATION_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id} className="bg-[#0d1217] text-[#dfe5ec]">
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
              className={`w-full py-2.5 px-4 rounded-xl text-xs transition-all ${
                !isVerifyingPin && pinDraft.length >= WALLET_PIN_MIN_LENGTH
                  ? 'bg-[#4bcc00] hover:bg-[#5cce14] text-[#0b2a00] font-bold cursor-pointer'
                  : 'bg-[#13191f] text-[#5b6876] border border-white/[0.09] font-semibold cursor-not-allowed'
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
                    className="w-full py-2 px-4 rounded-xl bg-[#4bcc00]/15 hover:bg-[#4bcc00]/25 border border-[#5cce14]/35 text-[#a9e87e] font-semibold text-xs transition-colors cursor-pointer"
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
                    className="w-full py-1.5 px-3 rounded-lg bg-[#13191f] hover:bg-[#19212a] border border-white/[0.10] text-[#becbda] text-[11px] font-medium transition-colors cursor-pointer"
                  >
                    {passkeyBusy ? 'Setting up Passkey...' : '+ Enable Passkey (Face ID / Touch ID)'}
                  </button>
                ) : (
                  <div className="flex items-center justify-between px-2 text-[10.5px] text-[#5cce14]">
                    <span>✓ Passkey active for Unlock &amp; Confirm</span>
                    <button
                      type="button"
                      onClick={() => {
                        clearWalletPasskey(walletId);
                        setPasskeyConfigured(false);
                      }}
                      className="text-[#8796a6] hover:text-[#f0616d] underline cursor-pointer"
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
      {/* PINNED TOP HEADER: Obsidian Bar matching TokenCheckPhoneApp */}
      <div
        className={`flex items-center gap-1.5 shrink-0 border-b border-white/[0.09] bg-[#13191f] ${
          embeddedInPhone ? 'px-3 py-2' : 'px-4 py-2.5'
        }`}
      >
        <img
          src="/assets/aistudio/cerria_logo.webp"
          alt="Cerria Wallet"
          draggable={false}
          className="w-6 h-6 rounded-lg object-cover shrink-0 border border-white/[0.12]"
        />

        <div
          data-wallet-uid-and-username-card="true"
          className="flex-1 min-w-0 flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg bg-[#0a0e12] border border-white/[0.12]"
        >
          <div className="min-w-0 flex items-center gap-1.5">
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                walletConnected && walletId
                  ? isReadOnlyWallet
                    ? 'bg-[#f5b13d]'
                    : 'bg-[#5cce14]'
                  : 'bg-[#5b6876]'
              }`}
            />
            <span
              data-wallet-active-uid="true"
              className="text-[11px] font-mono font-semibold text-[#dfe5ec] truncate"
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
                  className="w-5 h-5 rounded-md bg-[#19212a] hover:bg-white/10 text-[#becbda] hover:text-[#dfe5ec] border border-white/[0.10] flex items-center justify-center transition-colors cursor-pointer"
                >
                  {copiedAddress ? (
                    <Check className="w-3 h-3 text-[#5cce14]" aria-hidden="true" />
                  ) : (
                    <Copy className="w-2.5 h-2.5" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  data-personal-wallet-switch-signer-btn="true"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onOpenWalletSelector();
                  }}
                  className="px-2 py-0.5 rounded-md bg-[#19212a] hover:bg-white/10 text-[#dfe5ec] border border-white/[0.10] font-semibold text-[9.5px] transition-colors cursor-pointer"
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
                className="px-2 py-0.5 rounded-md bg-[#4bcc00] hover:bg-[#5cce14] text-[#0b2a00] font-bold text-[10px] transition-colors cursor-pointer"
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
          className="w-7 h-7 rounded-lg bg-[#19212a] hover:bg-white/10 border border-white/[0.12] text-[#becbda] hover:text-[#dfe5ec] flex items-center justify-center transition-colors cursor-pointer shrink-0"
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
          onClick={async () => {
            soundEngine.playUiClick();
            if (privyBridge.authenticated && privyBridge.ready) {
              try {
                privyBridge.openPrivyMfaEnrollment();
              } catch {
                await privyBridge.linkPrivyPasskey().catch(() => {});
              }
              return;
            }
            if (walletId) {
              const res = await registerWalletPasskey(walletId);
              if (res.ok) setPasskeyConfigured(true);
            } else {
              onOpenWalletSelector();
            }
          }}
          aria-label="Transaction Protection (Passkey & 2FA)"
          title={
            privyBridge.hasPrivyPasskeyLinked || passkeyConfigured
              ? 'Transaction Protection Active'
              : 'Set Up Transaction Protection (Passkey / 2FA)'
          }
          className={`w-7 h-7 rounded-lg border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
            privyBridge.hasPrivyPasskeyLinked || passkeyConfigured
              ? 'bg-[#4bcc00]/15 border-[#5cce14]/45 text-[#5cce14] hover:bg-[#4bcc00]/25'
              : 'bg-[#19212a] hover:bg-white/10 border-white/[0.12] text-[#becbda] hover:text-[#dfe5ec]'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
        </button>

        {!embeddedInPhone && onClose && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiCancel();
              onClose();
            }}
            className="w-7 h-7 rounded-lg bg-[#19212a] hover:bg-white/10 border border-white/[0.12] text-[#8796a6] hover:text-[#f0616d] flex items-center justify-center transition-colors cursor-pointer shrink-0"
            aria-label="Close Wallet"
          >
            <X className="w-3.5 h-3.5 stroke-[2.2]" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* MIDDLE VIEWPORT */}
      <div
        className={`flex-1 min-h-0 flex flex-col overflow-y-auto no-scrollbar ${
          embeddedInPhone ? 'px-3 py-2.5' : 'px-4 py-3'
        }`}
      >
        {activeBottomTab === 'wallet' ? (
          <div className="flex-1 min-h-0 flex flex-col justify-between gap-2.5">
            {/* PENDING REQUESTS */}
            {pendingTxs.length > 0 && (
              <div data-wallet-pending-section="true" className="space-y-1.5">
                <div className="flex items-center justify-between px-0.5">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#f5b13d]">
                    Waiting for Confirmation
                  </span>
                  <span className="text-[10px] font-mono tabular-nums text-[#8796a6]">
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
                      className={`rounded-xl p-2.5 border space-y-1.5 ${
                        expired
                          ? 'bg-[#211317] border-[#f0616d]/35'
                          : 'bg-[#13191f] border-[#f5b13d]/35'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#dfe5ec] truncate">
                            {summary.actionLabel}
                          </div>
                          <div className="text-[10px] text-[#8796a6] truncate mt-0.5">
                            To: <span className="font-mono text-[#becbda]">{summary.recipientLabel}</span>
                          </div>
                        </div>
                        {summary.amountLabel && (
                          <span className="px-2 py-0.5 rounded-md bg-[#0a0e12] border border-white/[0.10] text-[10px] font-mono font-semibold text-[#5cce14] shrink-0">
                            {summary.amountLabel}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/[0.08]">
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-medium font-mono tabular-nums ${
                            expired ? 'text-[#f0616d]' : 'text-[#f5b13d]'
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
                            className="px-2.5 py-1 rounded-lg bg-[#19212a] hover:bg-white/10 text-[#dfe5ec] border border-white/[0.10] text-[10.5px] font-semibold cursor-pointer transition-colors"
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
                            className="px-3 py-1 rounded-lg bg-[#4bcc00] hover:bg-[#5cce14] text-[#0b2a00] text-[10.5px] font-bold cursor-pointer transition-colors"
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

            {/* COMPACT OBSIDIAN PORTFOLIO & 4-CURRENCY OVERVIEW STRIP */}
            <div className="rounded-xl bg-[#13191f] border border-white/[0.09] overflow-hidden shrink-0">
              <div className="px-3 py-2 border-b border-white/[0.08] flex items-center justify-between gap-2">
                <div className="min-w-0 flex items-baseline gap-2">
                  <span className="text-[10px] font-medium text-[#8796a6]">Portfolio</span>
                  <span className="text-[15px] font-bold font-mono tabular-nums text-[#dfe5ec] leading-none">
                    {isBalanceVisible
                      ? `$${totalPortfolioUsd.toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}`
                      : MASKED_BALANCE_TEXT}
                  </span>
                </div>
                <span className="inline-flex items-center gap-1.5 text-[10px] font-medium text-[#8796a6] shrink-0">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isDevnetCluster ? 'bg-[#f5b13d]' : 'bg-[#5cce14]'
                    }`}
                  />
                  <span>{networkLabel}</span>
                </span>
              </div>

              <div className="grid grid-cols-4 divide-x divide-white/[0.07] bg-[#0a0e12]/55">
                {orderedBalances.map((row) => {
                  const isActiveCard = selectedCardId === row.id;
                  const shortLabel =
                    row.id === 'CERBUCK'
                      ? 'CerBucks'
                      : row.id === 'CERCOIN'
                        ? 'CerCoins'
                        : row.id;
                  return (
                    <button
                      key={row.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playSoftTap();
                        setSelectedCardId(row.id);
                      }}
                      className={`px-1.5 py-2 text-center transition-colors cursor-pointer relative ${
                        isActiveCard
                          ? 'bg-[#19212a] text-[#dfe5ec]'
                          : 'hover:bg-white/[0.03] text-[#becbda]'
                      }`}
                    >
                      <div
                        className={`text-[9px] leading-none truncate ${
                          isActiveCard ? 'text-[#5cce14] font-semibold' : 'text-[#8796a6]'
                        }`}
                      >
                        {shortLabel}
                      </div>
                      <div className="mt-1 text-[11px] font-bold font-mono tabular-nums text-[#dfe5ec] truncate leading-none">
                        {isBalanceVisible ? row.formattedAmount : '••••'}
                      </div>
                      {isActiveCard && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-[#5cce14]"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* PRESERVED INTERACTIVE 4-CARD EMBOSSED STACK (RESPITE · SOL · CerBucks · CerCoins) */}
            <div data-wallet-balances-section="true" className="my-auto">
              <WalletCurrencyCardStack
                balances={orderedBalances}
                isBalanceVisible={isBalanceVisible}
                roleSubtitles={CURRENCY_ROLE_SUBTITLE}
                frontId={selectedCardId}
                onSelectFrontId={setSelectedCardId}
              />
            </div>
          </div>
        ) : activeBottomTab === 'deposit' ? (
          <div
            data-wallet-deposit-panel="true"
            className="flex-1 min-h-0 flex flex-col justify-between gap-2.5"
          >
            {/* HERO: CENTERED RECEIVE SOL QR CARD */}
            <div className="rounded-xl bg-[#13191f] border border-white/[0.09] px-3.5 py-3 flex flex-col items-center text-center">
              <div className="w-full flex items-center justify-between gap-2 pb-2 border-b border-white/[0.08]">
                <span className="text-[12.5px] font-bold tracking-tight text-[#dfe5ec]">
                  Receive SOL
                </span>
                <span
                  className={`text-[10px] font-semibold font-mono ${
                    isDevnetCluster ? 'text-[#f5b13d]' : 'text-[#5cce14]'
                  }`}
                >
                  {isDevnetCluster ? 'Solana Devnet' : 'Solana Mainnet'}
                </span>
              </div>

              <div className="my-2.5 w-[164px] h-[164px] rounded-xl bg-white p-2.5 flex items-center justify-center shadow-[0_12px_28px_rgba(0,0,0,0.45)]">
                {depositQrDataUri ? (
                  <img
                    src={depositQrDataUri}
                    alt="Solana wallet receive QR"
                    draggable={false}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <QrCode className="w-12 h-12 text-slate-400" aria-hidden="true" />
                )}
              </div>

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
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0a0e12] hover:bg-[#19212a] border border-white/[0.12] text-[#dfe5ec] cursor-pointer transition-colors"
                >
                  <span className="text-[11.5px] font-mono font-semibold tracking-tight truncate">
                    {displayWalletLabel}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${
                      copiedAddress
                        ? 'bg-[#4bcc00]/20 text-[#5cce14]'
                        : 'bg-[#19212a] text-[#becbda]'
                    }`}
                  >
                    {copiedAddress ? (
                      <>
                        <Check className="w-3 h-3" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" aria-hidden="true" />
                        <span>Copy</span>
                      </>
                    )}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onOpenWalletSelector();
                  }}
                  className="w-full py-2.5 rounded-xl bg-[#4bcc00] hover:bg-[#5cce14] text-[#0b2a00] text-[11.5px] font-bold cursor-pointer transition-colors"
                >
                  Connect Wallet
                </button>
              )}

              <p className="text-[9.5px] text-[#8796a6] mt-2 leading-tight">
                Only send SOL or SPL tokens on Solana to this address
              </p>
            </div>

            {/* COMPACT BUY SOL / FAUCET SECTION */}
            <div className="rounded-xl bg-[#13191f] border border-white/[0.09] p-2.5 space-y-2 shrink-0">
              <div className="flex items-center justify-between px-0.5 text-[10.5px]">
                <span className="font-semibold text-[#becbda]">
                  {isDevnetCluster ? 'Get Free Test SOL' : 'Buy SOL'}
                </span>
                <span className="font-mono tabular-nums text-[#5cce14] font-semibold">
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
                    className="w-full py-2.5 px-3 rounded-xl bg-[#4bcc00] hover:bg-[#5cce14] disabled:opacity-60 text-[#0b2a00] flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-[11.5px] font-bold">
                        {fundingBusy ? 'Sending Devnet SOL...' : 'Get Free Devnet SOL'}
                      </div>
                      <div className="text-[9.5px] text-[#0b2a00]/80 font-medium truncate">
                        1-click Solana Devnet airdrop to your wallet
                      </div>
                    </div>
                    <span className="text-[9.5px] font-bold bg-[#0b2a00]/15 text-[#0b2a00] px-2 py-0.5 rounded-md shrink-0">
                      Free
                    </span>
                  </button>
                  {fundingNotice && (
                    <div
                      className={`px-2.5 py-1.5 rounded-lg border text-[10px] ${
                        fundingNotice.startsWith('✓')
                          ? 'bg-[#4bcc00]/15 border-[#5cce14]/35 text-[#a9e87e]'
                          : 'bg-[#261f12] border-[#f5b13d]/35 text-[#f7d08a]'
                      }`}
                    >
                      {fundingNotice}
                    </div>
                  )}
                  <div className="flex items-center justify-between px-0.5 pt-0.5 text-[10px] text-[#8796a6]">
                    <span>Backup faucet:</span>
                    <a
                      href="https://faucet.solana.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#f5b13d] hover:text-[#f7d08a] font-semibold"
                    >
                      <span>faucet.solana.com</span>
                      <ExternalLink className="w-2.5 h-2.5" aria-hidden="true" />
                    </a>
                  </div>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={fundingBusy}
                    onClick={() => void handleOpenPrivyFunding()}
                    className="w-full py-2.5 px-3 rounded-xl bg-[#4bcc00] hover:bg-[#5cce14] disabled:opacity-60 text-[#0b2a00] flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-[11.5px] font-bold">
                        {fundingBusy ? 'Opening Funding...' : 'Buy with Card / Apple Pay'}
                      </div>
                      <div className="text-[9.5px] text-[#0b2a00]/80 font-medium truncate">
                        Privy Funding · MoonPay &amp; Coinbase Pay
                      </div>
                    </div>
                    <span className="text-[9.5px] font-bold bg-[#0b2a00]/15 text-[#0b2a00] px-2 py-0.5 rounded-md shrink-0">
                      Instant
                    </span>
                  </button>

                  <div className="flex items-center justify-between gap-2 px-0.5 pt-0.5 text-[10px]">
                    <span className="text-[#8796a6]">Or buy via</span>
                    <div className="flex items-center gap-1.5">
                      <a
                        href="https://jup.ag/onboard/onramp"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#0a0e12] hover:bg-[#19212a] border border-white/[0.10] text-[#dfe5ec] font-semibold transition-colors"
                      >
                        <span>Jupiter</span>
                        <ExternalLink className="w-2.5 h-2.5 text-[#5cce14]" aria-hidden="true" />
                      </a>
                      <a
                        href={
                          walletId && isValidSolanaAddress(walletId)
                            ? `https://buy.moonpay.com/?currencyCode=sol&walletAddress=${encodeURIComponent(walletId)}`
                            : 'https://buy.moonpay.com/?currencyCode=sol'
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#0a0e12] hover:bg-[#19212a] border border-white/[0.10] text-[#dfe5ec] font-semibold transition-colors"
                      >
                        <span>MoonPay</span>
                        <ExternalLink className="w-2.5 h-2.5 text-purple-300" aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                </>
              )}

              {!isDevnetCluster && fundingNotice && (
                <div className="px-2.5 py-1.5 rounded-lg bg-[#261f12] border border-[#f5b13d]/35 text-[10px] text-[#f7d08a]">
                  {fundingNotice}
                </div>
              )}
            </div>
          </div>
        ) : activeBottomTab === 'send' ? (
          <div
            data-wallet-send-sol-card="true"
            className="flex-1 min-h-0 flex flex-col justify-between gap-2.5"
          >
            <div className="rounded-xl bg-[#13191f] border border-white/[0.10] p-3 space-y-2.5">
              <div className="flex items-center justify-between text-[10.5px]">
                <span className="font-bold uppercase tracking-[0.08em] text-[#5cce14]">
                  Send SOL · On-Chain
                </span>
                <span className="font-mono tabular-nums text-[#8796a6]">
                  Bal: <strong className="text-[#dfe5ec]">{solBalance.toFixed(4)}</strong> SOL
                </span>
              </div>

              {/* Recessed Amount Input Box */}
              <div className="space-y-1">
                <label
                  htmlFor="wallet-send-sol-amount"
                  className="block text-[10px] font-semibold text-[#8796a6]"
                >
                  Amount
                </label>
                <div className="flex items-center gap-2 rounded-lg bg-[#0a0e12] border border-white/[0.16] hover:border-white/[0.26] focus-within:border-[#5cce14] focus-within:ring-2 focus-within:ring-[#5cce14]/25 px-3 py-2 transition-colors">
                  <input
                    id="wallet-send-sol-amount"
                    type="number"
                    inputMode="decimal"
                    step="0.005"
                    min={0.0001}
                    value={respiteTransferAmount}
                    onChange={(e) => onChangeRespiteTransferAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full min-w-0 bg-transparent text-[22px] font-bold font-mono tabular-nums text-[#dfe5ec] placeholder:text-[#5b6876] leading-snug py-0.5 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                  <div className="inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-lg bg-[#19212a] border border-white/[0.10] shrink-0">
                    <CurrencyEmbossedEmblem currency="SOL" className="w-5 h-5" />
                    <span className="text-xs font-bold text-[#dfe5ec]">SOL</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                {['0.01', '0.05', '0.1'].map((presetStr) => {
                  const active = respiteTransferAmount === presetStr;
                  return (
                    <button
                      key={presetStr}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        onChangeRespiteTransferAmount(presetStr);
                      }}
                      className={`flex-1 py-1.5 rounded-md text-[10.5px] font-mono font-bold transition-colors cursor-pointer border ${
                        active
                          ? 'bg-[#19212a] border-[#5cce14]/70 text-[#5cce14]'
                          : 'bg-[#0a0e12] hover:bg-[#19212a] text-[#becbda] border-white/[0.10]'
                      }`}
                    >
                      {presetStr}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    const safeMax = Math.max(0.001, Math.floor((solBalance - 0.005) * 10000) / 10000);
                    onChangeRespiteTransferAmount(safeMax.toFixed(4));
                  }}
                  className="flex-1 py-1.5 rounded-md text-[10.5px] font-bold transition-colors cursor-pointer bg-[#0a0e12] hover:bg-[#19212a] text-[#5cce14] border border-[#5cce14]/40"
                >
                  Max
                </button>
              </div>

              <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#0a0e12] border border-white/[0.14] focus-within:border-[#5cce14] focus-within:ring-2 focus-within:ring-[#5cce14]/20 transition-colors">
                <span className="text-[10px] font-bold text-[#8796a6] shrink-0 w-7">To</span>
                <input
                  type="text"
                  value={respiteTransferRecipient}
                  onChange={(e) => onChangeRespiteTransferRecipient(e.target.value)}
                  placeholder="Solana wallet address (e.g. 7xKp...9mQz)"
                  className="w-full bg-transparent text-xs font-mono text-[#dfe5ec] placeholder:text-[#5b6876] focus:outline-none"
                />
              </div>

              {onChangeRespiteTransferNote && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#0a0e12] border border-white/[0.14] focus-within:border-[#5cce14] focus-within:ring-2 focus-within:ring-[#5cce14]/20 transition-colors">
                  <span className="text-[10px] font-bold text-[#8796a6] shrink-0 w-7">Note</span>
                  <input
                    type="text"
                    maxLength={140}
                    value={respiteTransferNote}
                    onChange={(e) => onChangeRespiteTransferNote(e.target.value)}
                    placeholder="Optional memo for recipient..."
                    className="w-full bg-transparent text-[11.5px] text-[#dfe5ec] placeholder:text-[#5b6876] focus:outline-none"
                  />
                </div>
              )}
            </div>

            {respiteTransferStatus && (
              <div
                className={`px-3 py-2 rounded-xl border text-[11px] font-medium ${
                  respiteTransferStatus.type === 'success'
                    ? 'bg-[#4bcc00]/15 border-[#5cce14]/35 text-[#a9e87e]'
                    : 'bg-[#2a1419] border-[#f0616d]/35 text-[#f7a8b0]'
                }`}
              >
                <div>{respiteTransferStatus.text}</div>
                {respiteTransferStatus.txHash && (
                  <a
                    href={getSolscanTxUrl(respiteTransferStatus.txHash)}
                    target="_blank"
                    rel="noreferrer"
                    className="underline text-[#5cce14] break-all"
                  >
                    View on Solscan ↗
                  </a>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-1 text-[10px] text-[#8796a6]">
                <span>Native {networkLabel} transfer</span>
                <span className="font-mono tabular-nums">Fee: &lt; $0.001</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  void onSendRespite();
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-[#4bcc00] hover:bg-[#5cce14] text-[#0b2a00] font-bold text-xs transition-colors cursor-pointer"
              >
                Send {Number(respiteTransferAmount) > 0 ? respiteTransferAmount : ''} SOL ↗
              </button>
              <p className="text-[9.5px] text-center text-[#5b6876]">
                Only native SOL is sent on-chain. RESPITE is an in-game credit.
              </p>
            </div>
          </div>
        ) : activeBottomTab === 'exchange' ? (
          <div
            data-wallet-exchange-panel="true"
            className="flex-1 min-h-0 flex flex-col justify-between gap-2"
          >
            <div className="space-y-2">
              {/* HANA COMPACT SWAP GUIDE (optional dismissible banner) */}
              {shouldShowHanaSwapGuide && (
                <div
                  data-wallet-hana-swap-guide="true"
                  className="rounded-xl bg-[#13191f] border border-[#5cce14]/35 px-2.5 py-2 flex items-center gap-2"
                >
                  <HanaSvgPortrait className="w-7 h-7 shrink-0" />
                  <p className="text-[10px] text-[#dfe5ec] leading-snug flex-1 min-w-0">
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
                    className="px-2 py-0.5 rounded-md bg-[#19212a] hover:bg-white/10 border border-white/[0.10] text-[9.5px] font-semibold text-[#dfe5ec] cursor-pointer shrink-0"
                  >
                    Got it
                  </button>
                </div>
              )}

              {/* OBSIDIAN SEGMENTED PAIR SWITCHER */}
              <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[#13191f] border border-white/[0.08]">
                <button
                  type="button"
                  data-wallet-exchange-mode="sol_respite"
                  onClick={() => {
                    soundEngine.playUiTabSwitch(1);
                    setExchangeMode('sol_respite');
                    setExchangeFeedback(null);
                  }}
                  className={`py-1.5 px-2 rounded-md text-[10.5px] font-semibold transition-colors cursor-pointer ${
                    exchangeMode === 'sol_respite'
                      ? 'bg-[#19212a] text-[#dfe5ec] border border-white/[0.10]'
                      : 'text-[#8796a6] hover:text-[#dfe5ec] border border-transparent'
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
                  className={`py-1.5 px-2 rounded-md text-[10.5px] font-semibold transition-colors cursor-pointer ${
                    exchangeMode === 'cerbuck_cercoin'
                      ? 'bg-[#19212a] text-[#dfe5ec] border border-white/[0.10]'
                      : 'text-[#8796a6] hover:text-[#dfe5ec] border border-transparent'
                  }`}
                >
                  CerBucks → CerCoins
                </button>
              </div>

              {exchangeFeedback && (
                <div
                  className={`px-2.5 py-1.5 rounded-lg border text-[10.5px] font-medium flex items-center justify-between gap-2 ${
                    exchangeFeedback.type === 'success'
                      ? 'bg-[#4bcc00]/15 border-[#5cce14]/35 text-[#a9e87e]'
                      : 'bg-[#2a1419] border-[#f0616d]/35 text-[#f7a8b0]'
                  }`}
                >
                  <span className="truncate">{exchangeFeedback.text}</span>
                  {exchangeFeedback.txHash && (
                    <a
                      href={getSolscanTxUrl(exchangeFeedback.txHash)}
                      target="_blank"
                      rel="noreferrer"
                      className="underline text-[#5cce14] text-[10px] shrink-0"
                    >
                      Solscan ↗
                    </a>
                  )}
                </div>
              )}

              {exchangeMode === 'sol_respite' ? (
                <div data-wallet-sol-respite-swap-card="true" className="space-y-2">
                  {/* TOP CARD: YOU PAY (UNMISTAKABLE RECESSED NUMBER INPUT) */}
                  <div className="rounded-xl bg-[#13191f] border border-white/[0.10] p-3 space-y-2">
                    <div className="flex items-center justify-between text-[10.5px]">
                      <label
                        htmlFor="wallet-swap-amount-input"
                        className="font-semibold text-[#8796a6]"
                      >
                        You Pay
                      </label>
                      <span className="font-mono tabular-nums text-[#8796a6]">
                        Bal:{' '}
                        <strong className="text-[#dfe5ec]">
                          {isUsdcToRespite
                            ? usdcBalance.toFixed(2)
                            : isSolToRespite
                              ? solBalance.toFixed(3)
                              : respiteBalance.toLocaleString()}
                        </strong>{' '}
                        {swapFromLabel}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 rounded-lg bg-[#0a0e12] border border-white/[0.16] hover:border-white/[0.26] focus-within:border-[#5cce14] focus-within:ring-2 focus-within:ring-[#5cce14]/25 px-3 py-2 transition-colors">
                      <input
                        id="wallet-swap-amount-input"
                        type="number"
                        inputMode="decimal"
                        step={isUsdcToRespite ? '1' : isSolToRespite ? '0.005' : '10'}
                        min={isUsdcToRespite ? 1 : isSolToRespite ? 0.001 : 10}
                        value={swapAmountStr}
                        onChange={(e) => setSwapAmountStr(e.target.value)}
                        placeholder="0.00"
                        className="w-full min-w-0 bg-transparent text-[22px] font-bold font-mono tabular-nums text-[#dfe5ec] placeholder:text-[#5b6876] leading-snug py-0.5 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      />
                      <div className="inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-lg bg-[#19212a] border border-white/[0.10] shrink-0">
                        <CurrencyEmbossedEmblem currency={swapFromCurrency} className="w-5 h-5" />
                        <span className="text-xs font-bold text-[#dfe5ec]">{swapFromLabel}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-1.5 pt-0.5">
                      <span className="text-[10px] font-mono tabular-nums text-[#8796a6] shrink-0">
                        {swapUsdEstimate > 0 ? `≈ $${swapUsdEstimate.toFixed(2)}` : 'Enter amount'}
                      </span>
                      <div className="flex items-center gap-1 justify-end">
                        {['0.005', '0.01', '0.05', '0.1'].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => {
                              soundEngine.playUiClick();
                              setSwapDirection('sol_to_respite');
                              setSwapAmountStr(preset);
                            }}
                            className={`px-1.5 py-1 rounded-md text-[9.5px] font-mono font-bold transition-colors cursor-pointer border ${
                              swapAmountStr === preset
                                ? 'bg-[#19212a] border-[#5cce14]/70 text-[#5cce14]'
                                : 'bg-[#0a0e12] hover:bg-[#19212a] text-[#becbda] border-white/[0.10]'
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
                          className="px-1.5 py-1 rounded-md text-[9.5px] font-bold bg-[#0a0e12] hover:bg-[#19212a] border border-[#5cce14]/40 text-[#5cce14] cursor-pointer transition-colors"
                        >
                          Max
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* BOTTOM CARD: YOU RECEIVE (CLEAR READ-ONLY OUTPUT) */}
                  <div className="rounded-xl bg-[#13191f] border border-white/[0.09] p-3 space-y-2">
                    <div className="flex items-center justify-between text-[10.5px]">
                      <span className="font-semibold text-[#8796a6]">You Receive</span>
                      <span className="font-mono tabular-nums text-[#8796a6]">
                        Bal:{' '}
                        <strong className="text-[#dfe5ec]">
                          {isSolToRespite || isUsdcToRespite
                            ? respiteBalance.toLocaleString()
                            : solBalance.toFixed(3)}
                        </strong>{' '}
                        {swapToLabel}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 rounded-lg bg-[#0a0e12]/55 border border-white/[0.07] px-3 py-2">
                      <div className="text-[22px] font-bold font-mono tabular-nums text-[#a78bfa] leading-snug py-0.5 truncate">
                        {swapOutText}
                      </div>
                      <div className="inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-lg bg-[#19212a] border border-white/[0.08] shrink-0">
                        <CurrencyEmbossedEmblem currency={swapToCurrency} className="w-5 h-5" />
                        <span className="text-xs font-bold text-[#dfe5ec]">{swapToLabel}</span>
                      </div>
                    </div>
                  </div>

                  {/* COMPACT OBSIDIAN RATE STRIP */}
                  <div className="rounded-lg bg-[#13191f] border border-white/[0.08] px-3 py-2 space-y-0.5">
                    <div className="text-[10px] font-mono text-[#becbda] truncate">
                      {isUsdcToRespite
                        ? `1 RESPITE = $${DEFAULT_RESPITE_USD_ANCHOR.toFixed(2)} · 100 RESPITE = $1 USDC`
                        : `1 RESPITE = $${DEFAULT_RESPITE_USD_ANCHOR.toFixed(2)} · 1 SOL ≈ ${solToRespiteRate.toLocaleString()} RESPITE`}
                    </div>
                    <div className="text-[9.5px] text-[#8796a6] truncate">
                      {swapUsdEstimate > 0
                        ? `≈ $${swapUsdEstimate.toFixed(2)} USD · Real ${networkLabel} tx`
                        : `Real ${networkLabel} tx · Fee < $0.001`}
                    </div>
                  </div>
                </div>
              ) : (
                <div data-wallet-cerbuck-cercoin-exchange-card="true" className="space-y-2">
                  {/* TOP CARD: CERBUCKS */}
                  <div className="rounded-xl bg-[#13191f] border border-white/[0.10] p-3 space-y-2">
                    <div className="flex items-center justify-between text-[10.5px]">
                      <span className="font-semibold text-[#8796a6]">You Exchange</span>
                      <span className="font-mono tabular-nums text-[#8796a6]">
                        Have: <strong className="text-[#dfe5ec]">{cerbuckBalance.toLocaleString()}</strong>
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 rounded-lg bg-[#0a0e12] border border-white/[0.14] px-3 py-2">
                      <div className="text-[22px] font-bold font-mono tabular-nums text-[#34d399] leading-snug py-0.5 truncate">
                        {cerbuckTotalCost.toLocaleString()}
                      </div>
                      <div className="inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-lg bg-[#19212a] border border-white/[0.10] shrink-0">
                        <CurrencyEmbossedEmblem currency="CERBUCK" className="w-5 h-5" />
                        <span className="text-xs font-bold text-[#dfe5ec]">CerBucks</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-1.5 pt-0.5">
                      <span className="text-[10px] font-mono font-bold text-[#f5b13d] shrink-0">
                        Instant convert
                      </span>
                      <div className="flex items-center gap-1 justify-end">
                        {([25, 50, 75, 100] as const).map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            data-cerbuck-exchange-pct={pct}
                            onClick={() => {
                              soundEngine.playUiClick();
                              setCerbuckExchangePct(pct);
                            }}
                            className={`px-2 py-1 rounded-md text-[10px] font-mono font-bold transition-colors cursor-pointer border ${
                              cerbuckExchangePct === pct
                                ? 'bg-[#19212a] border-[#f5b13d]/70 text-[#f5b13d]'
                                : 'bg-[#0a0e12] hover:bg-[#19212a] text-[#becbda] border-white/[0.10]'
                            }`}
                          >
                            {pct === 100 ? 'MAX' : `${pct}%`}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* BOTTOM CARD: CERCOINS */}
                  <div className="rounded-xl bg-[#13191f] border border-white/[0.09] p-3 space-y-2">
                    <div className="flex items-center justify-between text-[10.5px]">
                      <span className="font-semibold text-[#8796a6]">You Receive</span>
                      <span className="font-mono tabular-nums text-[#8796a6]">
                        Now: <strong className="text-[#dfe5ec]">{cercoinBalance.toLocaleString()}</strong>
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 rounded-lg bg-[#0a0e12]/55 border border-white/[0.07] px-3 py-2">
                      <div className="text-[22px] font-bold font-mono tabular-nums text-[#fbbf24] leading-snug py-0.5 truncate">
                        +{cercoinTotalOut.toLocaleString()}
                      </div>
                      <div className="inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-lg bg-[#19212a] border border-white/[0.08] shrink-0">
                        <CurrencyEmbossedEmblem currency="CERCOIN" className="w-5 h-5" />
                        <span className="text-xs font-bold text-[#dfe5ec]">CerCoins</span>
                      </div>
                    </div>
                  </div>

                  {/* COMPACT OBSIDIAN RATE STRIP */}
                  <div className="rounded-lg bg-[#13191f] border border-white/[0.08] px-3 py-2 flex items-center justify-between text-[10px] text-[#8796a6]">
                    <span className="font-mono text-[#becbda]">
                      {cerbuckCostFor10Cercoin} CerBucks = 10 CerCoins
                    </span>
                    <span className="text-[#5cce14] font-semibold">No fee</span>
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
                className="w-full py-2.5 px-4 rounded-xl bg-[#4bcc00] hover:bg-[#5cce14] disabled:opacity-45 text-[#0b2a00] font-bold text-xs transition-colors cursor-pointer"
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
                className="w-full py-2.5 px-4 rounded-xl bg-[#f5b13d] hover:bg-[#f7bf59] disabled:opacity-40 text-[#1a1200] font-bold text-xs transition-colors cursor-pointer"
              >
                {cerbuckBalance < cerbuckTotalCost
                  ? `Need ${cerbuckTotalCost.toLocaleString()} CerBucks`
                  : `Exchange ${cerbuckTotalCost.toLocaleString()} CerBucks → +${cercoinTotalOut} CerCoins`}
              </button>
            )}
          </div>
        ) : (
          <div data-wallet-history-panel="true" className="space-y-2.5">
            {/* COMPACT HISTORY HEADER + REFRESH */}
            <div className="flex items-center justify-between px-0.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8796a6]">
                Recent Activity
              </span>
              <button
                type="button"
                data-wallet-refresh-history-btn="true"
                onClick={() => {
                  soundEngine.playUiClick();
                  onRefreshHistory();
                }}
                className="px-2.5 py-1 rounded-lg bg-[#13191f] hover:bg-[#19212a] text-[#dfe5ec] border border-white/[0.10] font-semibold text-[10px] transition-colors cursor-pointer shrink-0"
              >
                {isLoadingHistory ? 'Loading...' : '↻ Refresh'}
              </button>
            </div>

            {/* OBSIDIAN FILTER CHIPS (canonical order: ALL, RESPITE, SOL, CERBUCK, CERCOIN) */}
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
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold cursor-pointer transition-colors border ${
                    historyFilter === filterKey
                      ? 'bg-[#19212a] text-[#dfe5ec] border-[#5cce14]/65'
                      : 'bg-[#13191f] hover:bg-[#19212a] text-[#8796a6] border-white/[0.09]'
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
              <div className="p-5 rounded-xl bg-[#13191f] border border-white/[0.09] text-center text-xs font-medium text-[#8796a6]">
                Loading history...
              </div>
            ) : filteredHistory.length === 0 ? (
              <div
                data-wallet-history-empty="true"
                className="p-6 rounded-xl bg-[#13191f] border border-white/[0.09] text-center space-y-1"
              >
                <div className="text-xs font-semibold text-[#dfe5ec]">No activity yet</div>
                <div className="text-[11px] text-[#8796a6]">
                  Exchanges, shop purchases, and transfers will appear here.
                </div>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.07] rounded-xl bg-[#13191f] border border-white/[0.09] overflow-hidden">
                {filteredHistory.map((tx) => {
                  const isPositive = tx.amountText.trim().startsWith('+');
                  const amountTone = isPositive
                    ? WALLET_CARD_THEMES[tx.badgeCurrency].amountTextTone
                    : 'text-[#dfe5ec]';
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
                        <div className="text-xs font-bold text-[#dfe5ec] truncate">
                          {tx.reasoning_summary || tx.item_id || tx.actionLabel}
                        </div>
                        <div className="text-[10px] text-[#8796a6] flex items-center gap-1.5 flex-wrap">
                          <span>{formattedDate}</span>
                          {(tx.tx_signature || tx.near_tx_hash) && (
                            <>
                              <span>·</span>
                              <a
                                href={getSolscanTxUrl(tx.tx_signature || tx.near_tx_hash || '')}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[#5cce14] hover:text-[#7ee03e] hover:underline font-medium"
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

      {/* SINGLE PERSISTENT OBSIDIAN BOTTOM NAVIGATION DOCK */}
      <div
        className={`shrink-0 border-t border-white/[0.09] bg-[#0a0e12] ${
          embeddedInPhone ? 'px-3 py-2' : 'px-4 py-2.5'
        }`}
      >
        <div
          role="tablist"
          aria-label="Wallet Sections"
          className="grid grid-cols-5 gap-1 p-1 rounded-xl bg-[#13191f] border border-white/[0.08]"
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
            className={`relative py-1.5 rounded-lg flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
              activeBottomTab === 'wallet'
                ? 'bg-[#19212a] text-[#5cce14] border border-white/[0.10]'
                : 'text-[#8796a6] hover:text-[#dfe5ec] border border-transparent'
            }`}
          >
            <CreditCard className="w-4 h-4 stroke-[2]" aria-hidden="true" />
            <span className="text-[9.5px] font-bold leading-none">Cards</span>
            {activePendingCount > 0 && (
              <span className="absolute top-1 right-1 min-w-[14px] h-3.5 px-1 rounded-full bg-[#f0616d] text-white text-[8.5px] font-bold flex items-center justify-center">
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
            className={`py-1.5 rounded-lg flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
              activeBottomTab === 'deposit'
                ? 'bg-[#19212a] text-[#5cce14] border border-white/[0.10]'
                : 'text-[#8796a6] hover:text-[#dfe5ec] border border-transparent'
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
            className={`py-1.5 rounded-lg flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
              activeBottomTab === 'exchange'
                ? 'bg-[#19212a] text-[#5cce14] border border-white/[0.10]'
                : 'text-[#8796a6] hover:text-[#dfe5ec] border border-transparent'
            }`}
          >
            <ArrowLeftRight className="w-4 h-4 stroke-[2]" aria-hidden="true" />
            <span className="text-[9.5px] font-bold leading-none">Swap</span>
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
            className={`py-1.5 rounded-lg flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
              activeBottomTab === 'send'
                ? 'bg-[#19212a] text-[#5cce14] border border-white/[0.10]'
                : 'text-[#8796a6] hover:text-[#dfe5ec] border border-transparent'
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
            className={`py-1.5 rounded-lg flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
              activeBottomTab === 'history'
                ? 'bg-[#19212a] text-[#5cce14] border border-white/[0.10]'
                : 'text-[#8796a6] hover:text-[#dfe5ec] border border-transparent'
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
