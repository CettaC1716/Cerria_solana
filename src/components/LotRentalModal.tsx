import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CalendarDays,
  Check,
  Eye,
  EyeOff,
  Hammer,
  Lock,
  MapPin,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import {
  CITY_RENTAL_LOTS,
  DEFAULT_COMMERCIAL_CONFIG,
  SHOP_BUILDING_FORMS,
  getFlagshipShowcaseLotMeta,
  type CommercialSystemConfig,
  type ShopBuildingFormId,
  type ShopBuildingFormSpec,
} from '../game/cerriaCityRentalLotsRules';
import {
  MS_PER_DAY,
  resolveLotLifecycleStatus,
  type LotRentalStore,
} from '../game/shopRentalEngine';
import type { LotRentActionResult } from '../game/shopRentalClient';
import {
  loadPersistedStorefrontCatalogMap,
  resolveLotStorefrontConfig,
  savePersistedStorefrontCatalogMap,
  type LotStorefrontConfig,
  type StorefrontCatalogMap,
  type StoreSaleReceipt,
} from '../game/shopStorefrontCatalogEngine';
import { ShopStorefrontTabletModal } from './ShopStorefrontTabletModal';
import { soundEngine } from '../game/audio';
import {
  DEFAULT_FALLBACK_SOL_USD,
  SOLANA_CONFIG,
  formatShortSolanaAddress,
  respiteToSol,
  respiteToUsd,
} from '../lib/solanaConfig';
import { fetchSolanaSimplePrices } from '../lib/coingecko';
import { buildCerriaBlinkShareUrl } from '../lib/solanaPay';
import { SolanaPayCheckoutModal } from './SolanaPayCheckoutModal';
import {
  clearWalletPinUnlockSession,
  DEFAULT_WALLET_PIN_SESSION_DURATION,
  formatWalletPinSessionRemaining,
  hasWalletPinConfigured,
  readActiveWalletPinUnlockSession,
  saveWalletPinUnlockSession,
  verifyWalletPin,
  WALLET_PIN_MAX_LENGTH,
  WALLET_PIN_MIN_LENGTH,
  WALLET_PIN_SESSION_DURATION_OPTIONS,
  type WalletPinSessionDurationId,
} from '../lib/walletPinLock';

export interface LotRentalModalProps {
  open: boolean;
  lotId: string | null;
  store: LotRentalStore;
  /** Trimmed account id of the local player ('' when playing as a guest). */
  accountId: string;
  /** Optional display name for checkout receipts. */
  accountDisplayName?: string;
  /** Owned merchant / real-estate catalog item ids (e.g. shop_glass_corner_3story). */
  ownedMerchantItemIds: readonly string[];
  /** Connected wallet RESPITE balance for instant atomic settlement in the Storefront Tablet. */
  respiteBalance?: number;
  /** Connected wallet SOL balance for Atomic Swap-and-Pay lot rentals. */
  solBalance?: number;
  /** Connected wallet USDC balance for Atomic Swap-and-Pay lot rentals. */
  usdcBalance?: number;
  /** Optional live CoinGecko SOL/USD spot price. */
  solUsdPrice?: number;
  /** Currently previewed ShopBuildingFormId projected onto the 3D kiosk hologram. */
  previewBuildingFormId: ShopBuildingFormId | null;
  /** Updates the 3D kiosk hologram to reflect the chosen shop building form. */
  onPreviewBuildingForm: (formId: ShopBuildingFormId | null) => void;
  /** Opens the Real Estate Catalog directly on the Shops tab when player has no Shop NFTs. */
  onOpenShopCatalog?: () => void;
  /** Opens the Wallet Selector when an unauthenticated player wants to rent in production mode. */
  onConnectWallet?: () => void;
  onClose: () => void;
  onRent: (paymentOptions?: {
    currency?: 'RESPITE' | 'SOL' | 'USDC';
    qrReceipt?: { txHash: string; explorerUrl?: string; payer?: string };
  }) => Promise<LotRentActionResult> | LotRentActionResult | void;
  onExtend: (paymentOptions?: {
    currency?: 'RESPITE' | 'SOL' | 'USDC';
    qrReceipt?: { txHash: string; explorerUrl?: string; payer?: string };
  }) => Promise<LotRentActionResult> | LotRentActionResult | void;
  onEnd: () => void;
  /** Starts constructing the chosen shop building on this lot. */
  onPlaceBuilding: (formId: string) => void;
  /** Removes the building currently placed on this lot. */
  onRemoveBuilding: () => void;
  /** Updates the 3D rooftop billboard logo URL on the placed building. */
  onUpdateBillboardLogo?: (logoUrl: string | null) => void;
  /** Settles an atomic storefront purchase between buyer wallet and store owner wallet. */
  onSettleAtomicPurchase?: (params: {
    grossRespite: number;
    ownerSettledRespite: number;
    cityFeeRespite: number;
    isSelfOwnerPurchase: boolean;
    purchasedInventoryItemIds: string[];
  }) => void;
  /**
   * True when the placed building's catalog item is owned by the account
   * (a real My Things building); false for a free simulation build.
   */
  placedBuildingOwned: boolean;
  /**
   * When local QA Director mode is active as an unsigned guest (accountId === ''),
   * allow managing lots placed under the synthetic 'qa_tester' owner id.
   */
  qaAllowLocalTesterOwnership?: boolean;
  /** True ONLY when QA Director + Free Buy & Lot Sim is active (0-cost QA simulation). */
  qaFreeSimActive?: boolean;
  /** Live commercial pricing/term configuration fetched from `/api/shop-rent-quote`. */
  commercialConfig?: CommercialSystemConfig;
}

function formatDateTimeShort(ms: number): string {
  return new Date(ms).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const ALL_SHOP_FORMS: readonly ShopBuildingFormSpec[] = Object.values(SHOP_BUILDING_FORMS);
const NFT_SCAN_DURATION_MS = 680;

/**
 * Commercial Lot Rental & Shop Blueprint Scanner panel (when lot is unbuilt),
 * and Landscape Editorial Tablet Storefront (when a shop building is placed on the lot).
 */
export const LotRentalModal: React.FC<LotRentalModalProps> = ({
  open,
  lotId,
  store,
  accountId,
  accountDisplayName,
  ownedMerchantItemIds,
  respiteBalance = 0,
  solBalance = 0,
  usdcBalance = 0,
  solUsdPrice: solUsdPriceProp,
  previewBuildingFormId,
  onPreviewBuildingForm,
  onOpenShopCatalog,
  onConnectWallet,
  onClose,
  onRent,
  onExtend,
  onEnd,
  onPlaceBuilding,
  onRemoveBuilding,
  onUpdateBillboardLogo,
  onSettleAtomicPurchase,
  placedBuildingOwned,
  qaAllowLocalTesterOwnership = false,
  qaFreeSimActive = false,
  commercialConfig = DEFAULT_COMMERCIAL_CONFIG,
}) => {
  const [scanPhase, setScanPhase] = useState<'idle' | 'scanning' | 'done'>('idle');
  const [scanNonce, setScanNonce] = useState<number>(0);
  const [selectedFormId, setSelectedFormId] = useState<ShopBuildingFormId | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [storefrontMap, setStorefrontMap] = useState<StorefrontCatalogMap>(() =>
    loadPersistedStorefrontCatalogMap(),
  );

  // Confirm Wallet Rental Modal + Timed Wallet PIN Guard state
  const [pendingWalletConfirm, setPendingWalletConfirm] = useState<{
    mode: 'rent' | 'extend';
  } | null>(null);
  const [walletConfirmSubmitting, setWalletConfirmSubmitting] = useState<boolean>(false);
  const [walletConfirmError, setWalletConfirmError] = useState<string | null>(null);
  const [confirmPinInput, setConfirmPinInput] = useState<string>('');
  const [confirmPinVisible, setConfirmPinVisible] = useState<boolean>(false);
  const [confirmPinError, setConfirmPinError] = useState<string | null>(null);
  const [isVerifyingConfirmPin, setIsVerifyingConfirmPin] = useState<boolean>(false);
  const [keepPinUnlocked, setKeepPinUnlocked] = useState<boolean>(true);
  const [pinSessionDurationId, setPinSessionDurationId] = useState<WalletPinSessionDurationId>(
    DEFAULT_WALLET_PIN_SESSION_DURATION,
  );
  const [pinSessionNonce, setPinSessionNonce] = useState<number>(0);
  const [liveSolUsd, setLiveSolUsd] = useState<number>(
    solUsdPriceProp && solUsdPriceProp > 0 ? solUsdPriceProp : DEFAULT_FALLBACK_SOL_USD,
  );
  useEffect(() => {
    if (!open) return;
    if (solUsdPriceProp && solUsdPriceProp > 0) {
      setLiveSolUsd(solUsdPriceProp);
      return;
    }
    let cancelled = false;
    void fetchSolanaSimplePrices(['solana'])
      .then((map) => {
        const usd = map.solana?.usd;
        if (!cancelled && typeof usd === 'number' && Number.isFinite(usd) && usd > 0) {
          setLiveSolUsd(usd);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open, solUsdPriceProp]);
  const effectiveSolUsd =
    solUsdPriceProp && solUsdPriceProp > 0 ? solUsdPriceProp : liveSolUsd;
  const networkLabel =
    SOLANA_CONFIG.cluster === 'devnet' ? 'Solana Devnet' : 'Solana Mainnet';

  const spec = useMemo(
    () => (lotId ? CITY_RENTAL_LOTS.find((lot) => lot.slotId === lotId) ?? null : null),
    [lotId],
  );

  const flagshipMeta = useMemo(() => getFlagshipShowcaseLotMeta(lotId), [lotId]);
  const record = lotId ? store.rentalsByLotId[lotId] ?? null : null;
  const nowMs = Date.now();
  const lifecycle = resolveLotLifecycleStatus(record, nowMs);
  const isAvailable = !flagshipMeta && (!record || lifecycle === 'freeing');
  const normalizedOwnerId = record?.renterAccountId.trim().toLowerCase() ?? '';
  const normalizedAccountId = accountId.trim().toLowerCase();
  const allowQaOwnership = Boolean(qaAllowLocalTesterOwnership || qaFreeSimActive);
  const isMine =
    !flagshipMeta &&
    Boolean(record) &&
    ((Boolean(normalizedAccountId) && normalizedOwnerId === normalizedAccountId) ||
      (!normalizedAccountId && allowQaOwnership && normalizedOwnerId === 'qa_tester'));
  const isGrace = Boolean(record) && lifecycle === 'grace';
  const graceEndMs = record ? record.expiresAtMs + record.gracePeriodDays * MS_PER_DAY : 0;
  const placedForm =
    record?.placedBuildingFormId != null
      ? SHOP_BUILDING_FORMS[record.placedBuildingFormId]
      : null;

  const ownedShopForms = useMemo(() => {
    const ownedSet = new Set(ownedMerchantItemIds);
    return ALL_SHOP_FORMS.filter((form) => ownedSet.has(form.catalogItemId));
  }, [ownedMerchantItemIds]);

  const canScanAndBuild = open && !flagshipMeta && Boolean(spec) && Boolean(record) && isMine && !isAvailable && !placedForm;

  // Trigger NFT ownership scan whenever an owned unbuilt lot opens, finishes renting, or user rescans
  useEffect(() => {
    if (!canScanAndBuild) {
      setScanPhase('idle');
      setSelectedFormId(null);
      return;
    }
    setScanPhase('scanning');
    setSelectedFormId(null);
    onPreviewBuildingForm(null);
    const timer = window.setTimeout(() => {
      setScanPhase('done');
    }, NFT_SCAN_DURATION_MS);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canScanAndBuild, lotId, scanNonce]);

  // Keep local selection synced and reload persisted storefront map when modal opens
  useEffect(() => {
    if (!open) {
      setSelectedFormId(null);
      setPendingWalletConfirm(null);
      setWalletConfirmError(null);
      setWalletConfirmSubmitting(false);
      setConfirmPinInput('');
      setConfirmPinError(null);
      return;
    }
    setStorefrontMap(loadPersistedStorefrontCatalogMap());
  }, [open, lotId]);

  useEffect(() => {
    if (pendingWalletConfirm) {
      setWalletConfirmError(null);
      setConfirmPinInput('');
      setConfirmPinVisible(false);
      setConfirmPinError(null);
      setIsVerifyingConfirmPin(false);
    }
  }, [pendingWalletConfirm]);

  if (!open || !lotId || !spec) return null;

  const renderWalletConfirmModal = () => {
    if (!pendingWalletConfirm) return null;
    void pinSessionNonce;
    const isExtend = pendingWalletConfirm.mode === 'extend';
    const rentFee = qaFreeSimActive ? 0 : commercialConfig.rentPriceRespite;
    const cleanWallet = accountId.trim();
    const walletHasPin = !qaFreeSimActive && hasWalletPinConfigured(cleanWallet);
    const activePinSession = walletHasPin ? readActiveWalletPinUnlockSession(cleanWallet) : null;
    const isPinSessionUnlocked = !walletHasPin || activePinSession !== null;
    const hasSufficientBalance = qaFreeSimActive || respiteBalance >= rentFee;
    const remainingBalance = respiteBalance - rentFee;

    const handleConfirmWalletSubmit = async () => {
      if (!hasSufficientBalance || walletConfirmSubmitting || isVerifyingConfirmPin) return;
      setWalletConfirmError(null);

      if (walletHasPin && !isPinSessionUnlocked) {
        if (confirmPinInput.length < WALLET_PIN_MIN_LENGTH) {
          setConfirmPinError(
            `Enter your ${WALLET_PIN_MIN_LENGTH}–${WALLET_PIN_MAX_LENGTH} digit Wallet PIN.`,
          );
          return;
        }
        setIsVerifyingConfirmPin(true);
        setConfirmPinError(null);
        try {
          const ok = await verifyWalletPin(confirmPinInput, cleanWallet);
          if (!ok) {
            soundEngine.playUiCancel();
            setConfirmPinError('Incorrect Wallet PIN. Please try again.');
            setConfirmPinInput('');
            return;
          }
          if (keepPinUnlocked) {
            saveWalletPinUnlockSession(cleanWallet, pinSessionDurationId);
          } else {
            clearWalletPinUnlockSession(cleanWallet);
          }
          setPinSessionNonce((n) => n + 1);
        } finally {
          setIsVerifyingConfirmPin(false);
        }
      }

      setWalletConfirmSubmitting(true);
      try {
        const res = isExtend ? await onExtend() : await onRent();
        if (res && 'ok' in res && !res.ok) {
          soundEngine.playUiCancel();
          setWalletConfirmError(res.error || 'Could not complete lot rental transaction.');
          return;
        }
        soundEngine.playPickup();
        setPendingWalletConfirm(null);
      } catch (err) {
        soundEngine.playUiCancel();
        setWalletConfirmError(
          err instanceof Error ? err.message : 'Unexpected wallet confirmation error.',
        );
      } finally {
        setWalletConfirmSubmitting(false);
      }
    };

    if (!qaFreeSimActive) {
      return (
        <SolanaPayCheckoutModal
          isOpen={true}
          onClose={() => setPendingWalletConfirm(null)}
          title={
            isExtend
              ? `Extend Lease · Lot ${spec.shortCode}`
              : `Rent Commercial Lot ${spec.shortCode}`
          }
          actionLabel={
            isExtend
              ? `Commercial Lease Extension · Lot ${spec.shortCode}`
              : `Commercial Lot ${spec.shortCode} · ${commercialConfig.rentTermDays}d Lease`
          }
          deliveryLabel={`${spec.facingRoadLabel} · ${spec.width}m × ${spec.depth}m Commercial Plot`}
          badgeNote={`${commercialConfig.rentTermDays} days · ${commercialConfig.gracePeriodDays}d grace`}
          priceRespite={rentFee}
          allowRespite={true}
          recipientLabel="Cerria City Commercial Hub"
          accountDisplayName={accountDisplayName || 'Cerria Citizen'}
          accountWalletAddress={accountId}
          walletConnected={Boolean(accountId)}
          onConnectWallet={() => {
            setPendingWalletConfirm(null);
            onConnectWallet?.();
          }}
          respiteBalance={respiteBalance}
          solBalance={solBalance}
          usdcBalance={usdcBalance}
          solUsdPrice={effectiveSolUsd}
          memoPayload={`lot:${spec.shortCode}:${isExtend ? 'extend' : 'rent'}`}
          onConfirmDirect={async (selectedCurrency) => {
            const res = isExtend
              ? await onExtend({ currency: selectedCurrency })
              : await onRent({ currency: selectedCurrency });
            if (res && 'ok' in res && !res.ok) {
              return { ok: false, error: res.error || 'Could not complete lot lease payment.' };
            }
            soundEngine.playPickup();
            return {
              ok: true,
              txHash: res && 'txHash' in res ? res.txHash : undefined,
              explorerUrl: res && 'explorerUrl' in res ? res.explorerUrl : undefined,
            };
          }}
          onQrPaymentConfirmed={async (qr) => {
            const res = isExtend
              ? await onExtend({
                  currency: qr.currency,
                  qrReceipt: { txHash: qr.txHash, explorerUrl: qr.explorerUrl, payer: qr.payer },
                })
              : await onRent({
                  currency: qr.currency,
                  qrReceipt: { txHash: qr.txHash, explorerUrl: qr.explorerUrl, payer: qr.payer },
                });
            if (res && 'ok' in res && !res.ok) {
              return { ok: false, error: res.error || 'Could not activate lot lease after QR payment.' };
            }
            soundEngine.playPickup();
            return { ok: true, txHash: qr.txHash, explorerUrl: qr.explorerUrl };
          }}
        />
      );
    }

    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Confirm wallet lot rental"
        data-lot-rental-wallet-confirm="true"
        onClick={(e) => {
          e.stopPropagation();
          if (!walletConfirmSubmitting) setPendingWalletConfirm(null);
        }}
        className="fixed inset-0 z-[240] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-[400px] rounded-[26px] bg-gradient-to-b from-[#171e2f] via-[#121726] to-[#0d111d] border border-white/20 shadow-[0_28px_80px_rgba(0,0,0,0.68)] p-5 space-y-4 text-white"
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-extrabold tracking-widest uppercase border ${
                  qaFreeSimActive
                    ? 'bg-cyan-500/15 border-cyan-400/40 text-cyan-200'
                    : 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                }`}
              >
                {qaFreeSimActive ? (
                  <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>{qaFreeSimActive ? 'QA Free Simulation' : 'Confirm Wallet Rental'}</span>
              </div>
              <h3 className="mt-2 text-lg font-extrabold tracking-tight truncate">
                {isExtend
                  ? `Extend Lease · Lot ${spec.shortCode}`
                  : `Rent Commercial Lot ${spec.shortCode}`}
              </h3>
              <p className="mt-0.5 text-xs text-white/55 truncate">
                {commercialConfig.rentTermDays} days · {commercialConfig.gracePeriodDays}d grace ·{' '}
                {spec.facingRoadLabel}
              </p>
            </div>
            <button
              type="button"
              disabled={walletConfirmSubmitting}
              onClick={() => {
                soundEngine.playUiClick();
                setPendingWalletConfirm(null);
              }}
              aria-label="Close wallet confirmation"
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-white/80 cursor-pointer disabled:opacity-40 shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* Settlement Summary Card */}
          <div className="rounded-2xl bg-white/[0.05] border border-white/12 divide-y divide-white/10 text-xs overflow-hidden">
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
              <span className="text-white/55">Paying Wallet</span>
              <span className="font-mono font-bold text-[11px] text-white truncate max-w-[215px]">
                {qaFreeSimActive ? cleanWallet || 'qa_tester (Local QA)' : cleanWallet}
              </span>
            </div>
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
              <span className="text-white/55">Recipient</span>
              <span className="font-mono font-semibold text-[11px] text-white/85 truncate max-w-[215px]">
                {qaFreeSimActive
                  ? 'Local QA Memory (No On-Chain Tx)'
                  : SOLANA_CONFIG.treasuryWallet
                    ? formatShortSolanaAddress(SOLANA_CONFIG.treasuryWallet, 6, 6)
                    : 'Cerria Solana Treasury'}
              </span>
            </div>
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
              <span className="text-white/55">Lease Action</span>
              <span className="font-semibold text-white">
                {isExtend
                  ? `Extend +${commercialConfig.rentTermDays}d from expiry`
                  : `New ${commercialConfig.rentTermDays}d commercial lease`}
              </span>
            </div>
            <div className="px-3.5 py-3 flex items-center justify-between gap-2 bg-white/[0.03]">
              <div>
                <span className="font-bold text-white/90">Total Fee</span>
                {!qaFreeSimActive && (
                  <div className="text-[10px] text-white/60 mt-0.5 tabular-nums">
                    ≈ ${respiteToUsd(rentFee).toFixed(2)} USD ·{' '}
                    {respiteToSol(rentFee, effectiveSolUsd).toFixed(4)} SOL
                  </div>
                )}
              </div>
              <div className="text-right">
                <span
                  className={`font-extrabold text-sm tabular-nums ${
                    qaFreeSimActive ? 'text-cyan-300' : 'text-amber-300'
                  }`}
                >
                  {qaFreeSimActive
                    ? '0 RESPITE (QA Free)'
                    : `${rentFee.toLocaleString()} RESPITE`}
                </span>
              </div>
            </div>
          </div>

          {/* Live Balance Check (Production Mode) */}
          {!qaFreeSimActive && (
            <div
              className={`rounded-2xl border px-3.5 py-2.5 text-xs space-y-1 ${
                hasSufficientBalance
                  ? 'bg-emerald-500/10 border-emerald-400/30'
                  : 'bg-rose-500/12 border-rose-400/35'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-white/65">RESPITE Balance</span>
                <span className="font-mono font-bold tabular-nums text-white">
                  {respiteBalance.toLocaleString()} →{' '}
                  <span className={remainingBalance >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
                    {remainingBalance.toLocaleString()} RESPITE
                  </span>
                </span>
              </div>
              {!hasSufficientBalance && (
                <p className="text-[11px] font-semibold text-rose-200 flex items-center gap-1.5 pt-0.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Insufficient RESPITE balance to rent this plot.</span>
                </p>
              )}
            </div>
          )}

          {/* Wallet PIN Guard (when configured & Production Mode) */}
          {walletHasPin &&
            (isPinSessionUnlocked ? (
              <div className="rounded-2xl bg-emerald-500/10 border border-emerald-400/30 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-emerald-200">
                  PIN Session Active ·{' '}
                  {formatWalletPinSessionRemaining(activePinSession!.expiresAtMs)} left
                </span>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playSoftTap();
                    clearWalletPinUnlockSession(cleanWallet);
                    setPinSessionNonce((n) => n + 1);
                  }}
                  className="text-[11px] font-bold text-emerald-300 hover:underline cursor-pointer shrink-0"
                >
                  Lock now
                </button>
              </div>
            ) : (
              <div className="rounded-2xl p-3.5 bg-black/35 border border-white/12 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
                    <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                    Wallet PIN Security
                  </span>
                  <span className="text-[10.5px] text-white/50 font-mono">
                    {WALLET_PIN_MIN_LENGTH}–{WALLET_PIN_MAX_LENGTH} digits
                  </span>
                </div>
                <div className="relative flex items-center">
                  <input
                    type={confirmPinVisible ? 'text' : 'password'}
                    inputMode="numeric"
                    autoFocus
                    maxLength={WALLET_PIN_MAX_LENGTH}
                    value={confirmPinInput}
                    onChange={(e) => {
                      const digits = e.target.value
                        .replace(/\D/g, '')
                        .slice(0, WALLET_PIN_MAX_LENGTH);
                      setConfirmPinInput(digits);
                      setConfirmPinError(null);
                    }}
                    onKeyDown={(e) => {
                      if (
                        e.key === 'Enter' &&
                        confirmPinInput.length >= WALLET_PIN_MIN_LENGTH
                      ) {
                        e.preventDefault();
                        void handleConfirmWalletSubmit();
                      }
                    }}
                    placeholder="Enter Wallet PIN"
                    className="w-full rounded-xl bg-white/[0.08] border border-white/18 px-3.5 py-2 pr-10 text-xs font-mono tracking-widest text-white placeholder:text-white/40 placeholder:tracking-normal placeholder:font-sans outline-none focus:border-amber-300/70"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playSoftTap();
                      setConfirmPinVisible((v) => !v);
                    }}
                    aria-label={confirmPinVisible ? 'Hide PIN' : 'Show PIN'}
                    className="absolute right-2 w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/75 cursor-pointer"
                  >
                    {confirmPinVisible ? (
                      <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px] text-white/80">
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={keepPinUnlocked}
                      onChange={(e) => {
                        soundEngine.playSoftTap();
                        setKeepPinUnlocked(e.target.checked);
                      }}
                      className="w-3.5 h-3.5 rounded accent-emerald-400 cursor-pointer"
                    />
                    <span>Keep unlocked for</span>
                  </label>
                  <select
                    value={pinSessionDurationId}
                    disabled={!keepPinUnlocked}
                    onChange={(e) => {
                      soundEngine.playSoftTap();
                      setPinSessionDurationId(e.target.value as WalletPinSessionDurationId);
                    }}
                    aria-label="Keep wallet PIN unlocked duration"
                    className="px-2 py-1 rounded-lg bg-white/10 border border-white/15 text-[11px] font-bold text-white outline-none cursor-pointer disabled:opacity-40"
                  >
                    {WALLET_PIN_SESSION_DURATION_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id} className="bg-[#141622] text-white">
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                {confirmPinError && (
                  <p role="alert" className="text-[11px] font-semibold text-rose-300">
                    {confirmPinError}
                  </p>
                )}
              </div>
            ))}

          {walletConfirmError && (
            <div
              role="alert"
              className="rounded-xl bg-rose-500/15 border border-rose-400/40 px-3 py-2 text-[11.5px] font-semibold text-rose-200 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{walletConfirmError}</span>
            </div>
          )}

          {/* Footer Actions */}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              disabled={walletConfirmSubmitting}
              onClick={() => {
                soundEngine.playUiClick();
                setPendingWalletConfirm(null);
              }}
              className="py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/16 border border-white/15 text-xs font-bold text-white cursor-pointer disabled:opacity-40"
            >
              Cancel
            </button>
            <button
              type="button"
              data-lot-rental-wallet-confirm-submit="true"
              disabled={
                !hasSufficientBalance ||
                walletConfirmSubmitting ||
                isVerifyingConfirmPin ||
                (walletHasPin &&
                  !isPinSessionUnlocked &&
                  confirmPinInput.length < WALLET_PIN_MIN_LENGTH)
              }
              onClick={() => {
                void handleConfirmWalletSubmit();
              }}
              className="py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 hover:brightness-110 text-slate-950 text-xs font-extrabold tracking-tight shadow-[0_8px_22px_rgba(16,185,129,0.28)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {qaFreeSimActive
                ? walletConfirmSubmitting
                  ? 'Applying...'
                  : 'Confirm (QA Free)'
                : !hasSufficientBalance
                  ? 'Insufficient Balance'
                  : walletConfirmSubmitting
                    ? 'Confirming Wallet...'
                    : isVerifyingConfirmPin
                      ? 'Verifying PIN...'
                      : walletHasPin && !isPinSessionUnlocked
                        ? `Unlock & Pay ${rentFee} R`
                        : `Confirm & Pay ${rentFee} R`}
            </button>
            {!qaFreeSimActive && (
              <p className="col-span-2 text-center text-[10px] text-white/50 pt-0.5">
                Confirming signs a real {networkLabel} on-chain SOL transfer + memo · Verifiable
                Solscan receipt.
              </p>
            )}
          </div>
        </div>
      </div>
    );
  };

  // When a Shop Building is standing on this lot, open the Landscape Editorial Tablet Storefront!
  if (!flagshipMeta && record && !isAvailable && placedForm) {
    const activeStoreConfig = resolveLotStorefrontConfig(
      storefrontMap,
      lotId,
      placedForm.id,
    );

    const persistLotStoreConfig = (nextCfg: LotStorefrontConfig) => {
      setStorefrontMap((prev) => {
        const next = { ...prev, [lotId]: nextCfg };
        savePersistedStorefrontCatalogMap(next);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('cerria-storefront-updated'));
        }
        return next;
      });
    };

    return (
      <>
        <ShopStorefrontTabletModal
          lotId={lotId}
          buildingFormId={placedForm.id}
          config={activeStoreConfig}
          isOwner={isMine}
          ownerAccountId={record.renterAccountId}
          visitorAccountId={accountId || 'guest'}
          respiteBalance={respiteBalance > 0 ? respiteBalance : qaFreeSimActive ? 1250 : 0}
          solUsdPrice={effectiveSolUsd}
          ownedMerchantItemIds={ownedMerchantItemIds}
          billboardLogoUrl={record.billboardLogoUrl}
          leaseExpiresText={formatDateTimeShort(isGrace ? graceEndMs : record.expiresAtMs)}
          isGracePeriod={isGrace}
          termDays={record.termDays}
          onClose={onClose}
          onUpdateConfig={persistLotStoreConfig}
          onUpdateBillboardLogo={(logoUrl) => {
            onUpdateBillboardLogo?.(logoUrl);
          }}
          onAtomicPurchase={(purchase) => {
            const qtyByItemId: Record<string, number> = {};
            const purchasedInventoryItemIds: string[] = [];
            const newReceipts: StoreSaleReceipt[] = [];
            let unitsBought = 0;

            for (const line of purchase.items) {
              qtyByItemId[line.item.id] = (qtyByItemId[line.item.id] || 0) + line.quantity;
              unitsBought += line.quantity;
              if (line.item.linkedInventoryItemId) {
                purchasedInventoryItemIds.push(line.item.linkedInventoryItemId);
              }
              const lineGross = line.unitPriceRespite * line.quantity;
              const lineCityFee = Math.max(1, Math.round(lineGross * 0.025));
              newReceipts.push({
                id: `sale_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                lotId,
                itemId: line.item.id,
                itemTitle: line.item.title,
                colorLabel: line.colorLabel,
                tierLabel: line.tierLabel,
                quantity: line.quantity,
                grossRespite: lineGross,
                ownerSettledRespite: Math.max(0, lineGross - lineCityFee),
                cityFeeRespite: lineCityFee,
                buyerAccountId: accountId || 'guest',
                sellerAccountId: record.renterAccountId,
                timestampMs: Date.now(),
              });
            }

            const updatedItems = activeStoreConfig.items.map((it) => {
              const bought = qtyByItemId[it.id] || 0;
              if (!bought) return it;
              return {
                ...it,
                escrowStockCount: Math.max(0, it.escrowStockCount - bought),
              };
            });

            persistLotStoreConfig({
              ...activeStoreConfig,
              items: updatedItems,
              totalSettledOwnerRespite:
                activeStoreConfig.totalSettledOwnerRespite + purchase.ownerSettledRespite,
              totalCityFeeRespite:
                activeStoreConfig.totalCityFeeRespite + purchase.cityFeeRespite,
              totalUnitsSold: activeStoreConfig.totalUnitsSold + unitsBought,
              recentSales: [...newReceipts, ...activeStoreConfig.recentSales].slice(0, 20),
            });

            onSettleAtomicPurchase?.({
              grossRespite: purchase.grossRespite,
              ownerSettledRespite: purchase.ownerSettledRespite,
              cityFeeRespite: purchase.cityFeeRespite,
              isSelfOwnerPurchase: isMine,
              purchasedInventoryItemIds,
            });
          }}
          onExtendLease={() => {
            setPendingWalletConfirm({ mode: 'extend' });
          }}
          onEndLease={onEnd}
          onRemoveBuilding={onRemoveBuilding}
        />
        {renderWalletConfirmModal()}
      </>
    );
  }

  const selectedForm =
    selectedFormId != null
      ? ownedShopForms.find((f) => f.id === selectedFormId) ?? null
      : null;

  const statusMeta = flagshipMeta
    ? { label: 'Flagship occupied', dotClass: 'bg-sky-400', textClass: 'text-sky-300' }
    : isAvailable
      ? { label: 'Available to rent', dotClass: 'bg-emerald-400', textClass: 'text-emerald-300' }
      : isGrace
        ? { label: 'Grace period', dotClass: 'bg-amber-400', textClass: 'text-amber-300' }
        : isMine
          ? { label: 'Your active lease', dotClass: 'bg-cyan-400', textClass: 'text-cyan-300' }
          : { label: 'Leased by another player', dotClass: 'bg-rose-400', textClass: 'text-rose-300' };

  const handleClose = () => {
    soundEngine.playUiCancel();
    onPreviewBuildingForm(null);
    onClose();
  };

  const handleSelectCatalogForm = (form: ShopBuildingFormSpec) => {
    soundEngine.playUiClick();
    if (selectedFormId === form.id) {
      setSelectedFormId(null);
      onPreviewBuildingForm(null);
      return;
    }
    setSelectedFormId(form.id);
    onPreviewBuildingForm(form.id);
  };

  const handleConfirmBuild = () => {
    if (!selectedForm) return;
    soundEngine.playUiClick();
    onPlaceBuilding(selectedForm.id);
    // Close modal immediately so the player watches the 3D kiosk hologram loading animation materialize the GLB
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Shop lot ${spec.shortCode} rental`}
      data-lot-rental-modal="true"
      onClick={handleClose}
      className="fixed inset-0 z-[210] flex items-end sm:items-center justify-center sm:justify-start p-3 sm:p-6 bg-black/25 sm:bg-black/15 pointer-events-auto select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[384px] max-h-[86vh] flex flex-col rounded-[28px] bg-[#11161d]/94 backdrop-blur-2xl border border-white/[0.12] shadow-[0_24px_70px_rgba(0,0,0,0.62)] text-white overflow-hidden"
      >
        {/* Top Header (Aligned with CERRIA OS Smartphone UI) */}
        <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3.5 border-b border-white/[0.08] bg-white/[0.02] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-white/[0.07] border border-white/[0.10] flex items-center justify-center shrink-0">
              <Store className="w-5 h-5 text-white/90" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[15px] font-bold tracking-tight text-white truncate">
                {flagshipMeta ? flagshipMeta.name : `Commercial Lot ${spec.shortCode}`}
              </h2>
              <div className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-white/55 truncate">
                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusMeta.dotClass}`} />
                <span className={`font-medium ${statusMeta.textClass}`}>{statusMeta.label}</span>
                <span className="text-white/25" aria-hidden="true">
                  ·
                </span>
                <MapPin className="w-3 h-3 text-white/40 shrink-0" aria-hidden="true" />
                <span className="truncate">{spec.facingRoadLabel}</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close lot rental panel"
            data-lot-rental-close="true"
            onClick={handleClose}
            className="w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/[0.16] border border-white/[0.10] flex items-center justify-center text-white/75 hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Sheet Body */}
        <div className="px-5 py-4 space-y-4 overflow-y-auto">
          {flagshipMeta && (
            <div className="space-y-4" data-lot-rental-flagship={flagshipMeta.pavilionId}>
              <div className="rounded-2xl bg-sky-500/10 border border-sky-400/30 p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-white/60">Lot Status</span>
                  <span className="font-semibold text-sky-300">{flagshipMeta.badgeText}</span>
                </div>
                <div className="h-px bg-white/10" />
                <div className="flex items-center justify-between">
                  <span className="text-white/60">Plot Footprint</span>
                  <span className="font-semibold text-white">
                    {spec.width}m × {spec.depth}m Flagship Site
                  </span>
                </div>
                <div className="h-px bg-white/10" />
                <div className="flex items-center justify-between">
                  <span className="text-white/60">Rental Eligibility</span>
                  <span className="font-semibold text-amber-300">Not Rentable</span>
                </div>
              </div>
              <p className="text-xs leading-relaxed text-white/70">{flagshipMeta.description}</p>
              <button
                type="button"
                data-lot-rental-open-flagship={flagshipMeta.pavilionId}
                onClick={() => {
                  soundEngine.playUiConfirm();
                  const pavilion = flagshipMeta.pavilionId;
                  onPreviewBuildingForm(null);
                  onClose();
                  window.dispatchEvent(
                    new CustomEvent('open-flagship-pavilion-modal', {
                      detail: { pavilion },
                    }),
                  );
                }}
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-sky-400 to-cyan-300 hover:brightness-110 active:scale-[0.99] text-slate-950 text-sm font-extrabold tracking-tight shadow-[0_10px_28px_rgba(56,189,248,0.28)] transition-all cursor-pointer"
              >
                Open {flagshipMeta.shortLabel} →
              </button>
            </div>
          )}
          {/* Available Lot Flow */}
          {!flagshipMeta && isAvailable && (
            <>
              {qaFreeSimActive && (
                <div className="rounded-xl bg-cyan-500/12 border border-cyan-400/35 px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 font-bold text-cyan-200">
                    <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    QA Mode · Free Simulation Active
                  </span>
                  <span className="font-mono text-[10px] text-cyan-200/80 uppercase">0 Cost</span>
                </div>
              )}

              <div className="rounded-2xl bg-white/[0.04] border border-white/[0.08] p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-white/50">Plot Footprint</span>
                  <span className="font-semibold text-white">
                    {spec.width}m × {spec.depth}m Commercial
                  </span>
                </div>
                <div className="h-px bg-white/[0.07]" />
                <div className="flex items-center justify-between text-xs">
                  <span className="text-white/50">Lease Term</span>
                  <span className="font-semibold text-white">
                    {commercialConfig.rentTermDays} days · {commercialConfig.gracePeriodDays}d grace
                  </span>
                </div>
                <div className="h-px bg-white/[0.07]" />
                <div className="flex items-center justify-between text-xs">
                  <span className="text-white/50">Rental Fee</span>
                  {qaFreeSimActive ? (
                    <span className="font-semibold text-emerald-300">Free (QA Mode)</span>
                  ) : (
                    <div className="text-right tabular-nums">
                      <div className="font-bold text-white">
                        ${respiteToUsd(commercialConfig.rentPriceRespite).toFixed(2)} USD
                      </div>
                      <div className="text-[10.5px] text-white/50">
                        {commercialConfig.rentPriceRespite.toLocaleString()} RESPITE ·{' '}
                        {respiteToSol(commercialConfig.rentPriceRespite, effectiveSolUsd).toFixed(4)}{' '}
                        SOL
                      </div>
                    </div>
                  )}
                </div>
                {!qaFreeSimActive && accountId && (
                  <>
                    <div className="h-px bg-white/[0.07]" />
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-white/50">Payment Methods</span>
                      <span className="font-medium text-emerald-300/95">
                        SOL · USDC · RESPITE · QR
                      </span>
                    </div>
                  </>
                )}
              </div>

              <p className="text-xs leading-relaxed text-white/55">
                Rent this plot to preview your owned Shop Buildings live on the lot and open your
                own storefront. Payment auto-converts at checkout.
              </p>

              {accountId || qaFreeSimActive ? (
                <div className="space-y-2">
                  <button
                    type="button"
                    data-lot-rental-rent="true"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setPendingWalletConfirm({ mode: 'rent' });
                    }}
                    className="w-full py-3 rounded-2xl bg-white hover:bg-slate-100 active:scale-[0.99] text-slate-950 text-sm font-bold tracking-tight shadow-[0_8px_24px_rgba(0,0,0,0.35)] transition-all cursor-pointer"
                  >
                    {qaFreeSimActive
                      ? `Rent Lot ${spec.shortCode} — Free (QA)`
                      : `Rent Lot ${spec.shortCode} · $${respiteToUsd(commercialConfig.rentPriceRespite).toFixed(2)}`}
                  </button>
                  <div className="flex items-center justify-end gap-2 px-1">
                    <a
                      href={buildCerriaBlinkShareUrl({
                        kind: 'pay',
                        query: {
                          item: `lot_${spec.shortCode}`,
                          title: `Cerria Lot ${spec.shortCode} Lease`,
                          amountUsdc: respiteToUsd(commercialConfig.rentPriceRespite).toFixed(2),
                        },
                      })}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.10] text-[10.5px] font-medium text-white/75 hover:text-white transition-colors"
                    >
                      Share Payment Link ↗
                    </a>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <button
                    type="button"
                    data-lot-rental-connect-wallet="true"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onConnectWallet?.();
                    }}
                    className="w-full py-3 rounded-2xl bg-white hover:bg-slate-100 active:scale-[0.99] text-slate-950 text-sm font-bold tracking-tight transition-all cursor-pointer"
                  >
                    Sign In to Rent · ${respiteToUsd(commercialConfig.rentPriceRespite).toFixed(2)}
                  </button>
                  <p className="text-center text-[11px] text-white/45">
                    Sign in with Google or connect an account to lease this plot
                  </p>
                </div>
              )}
            </>
          )}

          {/* Rented By Another Player */}
          {!flagshipMeta && record && !isMine && !isAvailable && (
            <div className="rounded-2xl bg-white/[0.05] border border-white/12 p-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-white/55">Lease Started</span>
                <span className="font-semibold text-white/90">
                  {formatDateTimeShort(record.startedAtMs)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-white/55">Expires</span>
                <span className="font-semibold text-white/90">
                  {formatDateTimeShort(record.expiresAtMs)}
                </span>
              </div>
              {isGrace && (
                <div className="flex items-center justify-between text-amber-200">
                  <span className="text-amber-200/70">Grace Ends</span>
                  <span className="font-semibold">{formatDateTimeShort(graceEndMs)}</span>
                </div>
              )}
              <p className="pt-2 border-t border-white/10 text-white/55 leading-relaxed">
                This commercial plot is currently leased by another player. It reopens once the
                lease and grace period expire.
              </p>
            </div>
          )}

          {/* Owned Active Lease — Placed Building View */}
          {record && isMine && !isAvailable && placedForm && (
            <div className="rounded-2xl bg-white/[0.05] border border-white/14 p-3.5 space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-16 h-16 rounded-xl bg-slate-900/80 border border-white/12 overflow-hidden flex items-center justify-center shrink-0">
                  {!brokenImages[placedForm.id] ? (
                    <img
                      src={placedForm.renderImagePath}
                      alt={placedForm.name}
                      onError={() =>
                        setBrokenImages((prev) => ({ ...prev, [placedForm.id]: true }))
                      }
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Building2 className="w-7 h-7 text-cyan-300/75" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                    Active Storefront
                  </p>
                  <h3 className="text-sm font-bold text-white truncate">{placedForm.name}</h3>
                  <p className="mt-0.5 text-xs text-white/55">
                    {placedForm.stories} Floors · {placedForm.footprintWidthM}×
                    {placedForm.footprintDepthM}m
                  </p>
                </div>
              </div>
              <p className="text-xs text-white/55 leading-relaxed">
                {placedBuildingOwned
                  ? 'Linked to your owned Shop Building asset. Removing or ending the lease returns it to your Backpack.'
                  : 'Placed on this commercial plot. Removing it frees the plot for another blueprint.'}
              </p>
              <button
                type="button"
                data-lot-rental-remove-building="true"
                onClick={() => {
                  soundEngine.playUiClick();
                  onRemoveBuilding();
                }}
                className="w-full py-2.5 rounded-xl bg-rose-500/14 hover:bg-rose-500/24 border border-rose-400/35 text-rose-200 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                Remove Building
              </button>
            </div>
          )}

          {/* Owned Active Lease — NFT Ownership Scan + Blueprint Catalog */}
          {record && isMine && !isAvailable && !placedForm && (
            <div className="space-y-3">
              {/* Scanning State */}
              {scanPhase === 'scanning' && (
                <div
                  data-lot-rental-scanning="true"
                  className="rounded-2xl bg-gradient-to-b from-cyan-500/10 via-white/[0.04] to-emerald-500/10 border border-cyan-300/25 p-5 flex flex-col items-center text-center space-y-3 overflow-hidden relative"
                >
                  <div className="w-12 h-12 rounded-2xl bg-cyan-400/15 border border-cyan-300/35 flex items-center justify-center shadow-[0_0_24px_rgba(34,211,238,0.28)]">
                    <ScanLine className="w-6 h-6 text-cyan-300 animate-pulse" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-white">Scanning Building NFTs...</p>
                    <p className="mt-1 text-xs text-white/60">
                      Checking owned commercial blueprints in your wallet
                    </p>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-cyan-400 via-emerald-300 to-cyan-400 animate-pulse" />
                  </div>
                </div>
              )}

              {/* Scan Complete — Owned Blueprints Catalog */}
              {scanPhase === 'done' && ownedShopForms.length > 0 && (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-white/80">
                        Owned Building Catalog
                      </h3>
                      <p className="text-[11px] text-white/50">
                        {ownedShopForms.length} NFT blueprint
                        {ownedShopForms.length > 1 ? 's' : ''} detected · Select to project hologram
                      </p>
                    </div>
                    <button
                      type="button"
                      title="Rescan wallet NFTs"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setScanNonce((n) => n + 1);
                      }}
                      className="w-8 h-8 rounded-xl bg-white/8 hover:bg-white/16 border border-white/12 flex items-center justify-center text-white/70 hover:text-white transition-colors cursor-pointer shrink-0"
                    >
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="space-y-2">
                    {ownedShopForms.map((form) => {
                      const isSelected =
                        selectedFormId === form.id || previewBuildingFormId === form.id;
                      return (
                        <button
                          key={form.id}
                          type="button"
                          data-lot-rental-catalog-item={form.id}
                          onClick={() => handleSelectCatalogForm(form)}
                          className={`w-full text-left rounded-2xl p-2.5 border transition-all cursor-pointer flex items-center gap-3 ${
                            isSelected
                              ? 'bg-cyan-400/14 border-cyan-300/70 shadow-[0_0_24px_rgba(34,211,238,0.18)]'
                              : 'bg-white/[0.045] hover:bg-white/[0.08] border-white/12 hover:border-white/25'
                          }`}
                        >
                          <div className="w-16 h-16 rounded-xl bg-[#0b101b] border border-white/12 overflow-hidden flex items-center justify-center shrink-0 relative">
                            {!brokenImages[form.id] ? (
                              <img
                                src={form.renderImagePath}
                                alt={form.name}
                                onError={() =>
                                  setBrokenImages((prev) => ({ ...prev, [form.id]: true }))
                                }
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Building2 className="w-6 h-6 text-cyan-300/75" aria-hidden="true" />
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <p className="text-[13.5px] font-bold text-white truncate">
                              {form.name}
                            </p>
                            <p className="mt-0.5 text-[11.5px] text-white/60">
                              {form.stories} Floors · {form.footprintWidthM}×{form.footprintDepthM}m
                            </p>
                            <p className="mt-1 text-[11px] text-cyan-200/80 truncate">
                              {isSelected ? 'Projecting live on kiosk hologram' : form.subtitle}
                            </p>
                          </div>

                          <div
                            className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                              isSelected
                                ? 'bg-cyan-400 border-cyan-300 text-slate-950'
                                : 'border-white/20 bg-white/5 text-transparent'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5 stroke-[3]" aria-hidden="true" />
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Primary Build CTA — Active only when a blueprint is selected */}
                  <button
                    type="button"
                    disabled={!selectedForm}
                    data-lot-rental-place-building={selectedForm?.id ?? ''}
                    onClick={handleConfirmBuild}
                    className={`w-full py-3 rounded-2xl text-sm font-extrabold tracking-tight flex items-center justify-center gap-2 transition-all ${
                      selectedForm
                        ? 'bg-gradient-to-r from-emerald-400 to-cyan-400 hover:brightness-110 active:scale-[0.99] text-slate-950 shadow-[0_10px_28px_rgba(34,211,238,0.28)] cursor-pointer'
                        : 'bg-white/8 border border-white/12 text-white/35 cursor-not-allowed'
                    }`}
                  >
                    <Hammer className="w-4 h-4" aria-hidden="true" />
                    {selectedForm ? `Build ${selectedForm.name}` : 'Select a Building to Build'}
                  </button>
                </>
              )}

              {/* Scan Complete — No Shop Building NFTs Owned */}
              {scanPhase === 'done' && ownedShopForms.length === 0 && (
                <div className="rounded-2xl bg-white/[0.045] border border-white/12 p-5 text-center space-y-3">
                  <div className="w-11 h-11 mx-auto rounded-2xl bg-white/8 border border-white/14 flex items-center justify-center">
                    <Sparkles className="w-5 h-5 text-amber-300" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-white">No Shop Building NFTs Found</p>
                    <p className="mt-1 text-xs text-white/55 leading-relaxed">
                      Acquire a Shop Building blueprint from the Real Estate Catalog, then rescan
                      this kiosk to construct on Lot {spec.shortCode}.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    {onOpenShopCatalog && (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          onPreviewBuildingForm(null);
                          onOpenShopCatalog();
                        }}
                        className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 hover:brightness-110 text-slate-950 text-xs font-extrabold transition-all cursor-pointer"
                      >
                        Open Shop Catalog
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setScanNonce((n) => n + 1);
                      }}
                      className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/18 border border-white/15 text-white/85 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                      Rescan
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Compact Lease Footer for Active Own Rental */}
        {record && isMine && !isAvailable && (
          <div className="px-5 py-3.5 border-t border-white/10 bg-white/[0.025] space-y-2.5 shrink-0">
            <div className="flex items-center justify-between text-[11.5px] text-white/60">
              <span className="flex items-center gap-1.5">
                <CalendarDays className="w-3.5 h-3.5 text-cyan-300/80" aria-hidden="true" />
                {isGrace ? 'Grace ends' : 'Lease expires'}
              </span>
              <span className="font-semibold text-white/85">
                {formatDateTimeShort(isGrace ? graceEndMs : record.expiresAtMs)}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                data-lot-rental-extend="true"
                onClick={() => {
                  soundEngine.playUiClick();
                  setPendingWalletConfirm({ mode: 'extend' });
                }}
                className="py-2 rounded-xl bg-white/10 hover:bg-white/18 border border-white/15 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                {qaFreeSimActive
                  ? `Extend +${record.termDays}d (QA Free)`
                  : `Extend +${record.termDays}d · ${commercialConfig.rentPriceRespite} R`}
              </button>
              <button
                type="button"
                data-lot-rental-end="true"
                onClick={() => {
                  soundEngine.playUiClick();
                  onPreviewBuildingForm(null);
                  onEnd();
                }}
                className="py-2 rounded-xl bg-rose-500/14 hover:bg-rose-500/24 border border-rose-400/30 text-rose-200 text-xs font-bold transition-colors cursor-pointer"
              >
                End Lease
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Confirm Wallet Rental Modal (Production RESPITE + PIN Guard vs QA Free Simulation) */}
      {renderWalletConfirmModal()}
    </div>
  );
};
