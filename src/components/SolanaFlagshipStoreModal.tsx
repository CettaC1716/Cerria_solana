import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Backpack,
  Check,
  ChevronRight,
  Coins,
  Copy,
  ExternalLink,
  Loader2,
  Lock,
  QrCode,
  ShieldCheck,
  Store,
  Wallet,
  X,
} from 'lucide-react';
import { fetchSolanaSimplePrices } from '../lib/coingecko';
import { SOLANA_CONFIG } from '../lib/solanaConfig';
import {
  buildCerriaBlinkShareUrl,
  buildSolanaPayQrDataUri,
  buildSolanaPayTransferUrl,
} from '../lib/solanaPay';
import {
  CITIZEN_PASSPORT_MINT_PRICE_RESPITE,
  CITIZEN_PASSPORT_THEME_META,
  PASSPORT_CURRENCY_CONFIG,
  buildCitizenPassportSerial,
  computeCitizenPortfolioNetWorthUsd,
  type CitizenPassportRecord,
  type CitizenPassportTheme,
  type PassportDisplayCurrency,
} from '../lib/citizenPassport';
import { soundEngine } from '../game/audio';
import { CoinGeckoAttributionBadge } from './CoinGeckoAttributionBadge';
import {
  CitizenPassportCardArtwork,
  VerifiedCitizenBadge,
} from './CitizenPassportCardArtwork';
import { SolanaPayCheckoutModal, SolanaPayWordmark } from './SolanaPayCheckoutModal';
import type { CheckoutCurrency } from '../lib/solanaPayCheckout';

const ACHIEVEMENT_TITLES = [
  'Genesis Collector',
  'City Pioneer',
  'Market Analyst',
  'Harbor Angler',
] as const;

export interface PassportSubmitResult {
  ok: boolean;
  txHash?: string;
  explorerUrl?: string;
  error?: string;
}

export interface SolanaFlagshipStoreModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenDexSwap: () => void;
  onSwitchToCoinGeckoPavilion: () => void;
  playerDisplayName?: string;
  avatarUrl?: string;
  roleLabel?: string;
  accountKey?: string;
  walletConnected?: boolean;
  onConnectWallet?: () => void;
  onOpenWalletTopUp?: () => void;
  mintFeeRespite?: number;
  solBalance?: number;
  usdcBalance?: number;
  respiteBalance?: number;
  cercoinBalance?: number;
  cerbuckBalance?: number;
  solUsdPrice?: number;
  hasVerifiedPassport?: boolean;
  hasActivePassListing?: boolean;
  passportRecord?: CitizenPassportRecord | null;
  onMintOrUpdatePassport?: (
    record: CitizenPassportRecord,
    isFirstMint: boolean,
    paymentOptions?: {
      currency: CheckoutCurrency;
      qrReceipt?: { txHash: string; explorerUrl: string; payer?: string };
    },
  ) => Promise<PassportSubmitResult | void> | PassportSubmitResult | void;
  onOpenPassportInMyThings?: () => void;
  onOpenCerriaMarketplace?: () => void;
}

export const SolanaFlagshipStoreModal: React.FC<SolanaFlagshipStoreModalProps> = ({
  isOpen,
  onClose,
  onOpenDexSwap,
  onSwitchToCoinGeckoPavilion,
  playerDisplayName = 'Citizen',
  avatarUrl = '/assets/aistudio/avatars/player_male_default.png',
  roleLabel = 'City Builder',
  accountKey = 'guest_citizen',
  walletConnected = false,
  onConnectWallet,
  onOpenWalletTopUp,
  mintFeeRespite = CITIZEN_PASSPORT_MINT_PRICE_RESPITE,
  solBalance = 0,
  usdcBalance = 0,
  respiteBalance = 0,
  cercoinBalance = 0,
  cerbuckBalance = 0,
  solUsdPrice = 140,
  hasVerifiedPassport = false,
  hasActivePassListing = false,
  passportRecord = null,
  onMintOrUpdatePassport,
  onOpenPassportInMyThings,
  onOpenCerriaMarketplace,
}) => {
  const isPassLocked = hasVerifiedPassport || hasActivePassListing;
  const [theme, setTheme] = useState<CitizenPassportTheme>(
    passportRecord?.theme ?? 'solana_iridescent',
  );
  const [displayCurrency, setDisplayCurrency] = useState<PassportDisplayCurrency>(
    passportRecord?.displayCurrency ?? 'usd',
  );
  const [showAchievementBadge, setShowAchievementBadge] = useState<boolean>(
    passportRecord?.showAchievementBadge ?? true,
  );
  const [achievementTitle, setAchievementTitle] = useState<string>(
    passportRecord?.achievementTitle ?? ACHIEVEMENT_TITLES[0],
  );
  const [liveSolUsd, setLiveSolUsd] = useState<number>(solUsdPrice > 0 ? solUsdPrice : 140);
  const [fxRates, setFxRates] = useState<Record<PassportDisplayCurrency, number>>({
    usd: 1,
    idr: 16000,
    myr: 4.45,
    eur: 0.92,
  });
  const [copiedKey, setCopiedKey] = useState<'blink' | 'pay' | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [errorNote, setErrorNote] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState<boolean>(false);
  const [checkoutInitialMode, setCheckoutInitialMode] = useState<'direct' | 'qr'>('direct');

  useEffect(() => {
    if (!isOpen) return;
    if (passportRecord) {
      setTheme(passportRecord.theme);
      setDisplayCurrency(passportRecord.displayCurrency);
      setShowAchievementBadge(passportRecord.showAchievementBadge);
      setAchievementTitle(passportRecord.achievementTitle || ACHIEVEMENT_TITLES[0]);
    }
    setStatusNote(null);
    setErrorNote(null);
    setIsSubmitting(false);
  }, [isOpen, passportRecord]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    void fetchSolanaSimplePrices(['solana', 'usd-coin'], ['usd', 'idr', 'myr', 'eur'])
      .then((res) => {
        if (cancelled) return;
        const solPrice = res?.solana?.usd;
        if (typeof solPrice === 'number' && solPrice > 0) {
          setLiveSolUsd(solPrice);
        }
        const usdc = res?.['usd-coin'];
        if (usdc) {
          setFxRates({
            usd: 1,
            idr: typeof usdc.idr === 'number' && usdc.idr > 0 ? usdc.idr : 16000,
            myr: typeof usdc.myr === 'number' && usdc.myr > 0 ? usdc.myr : 4.45,
            eur: typeof usdc.eur === 'number' && usdc.eur > 0 ? usdc.eur : 0.92,
          });
        }
      })
      .catch(() => {
        // Keep graceful defaults when offline
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const cleanName = useMemo(
    () => playerDisplayName.replace(/\s*\((ANDA|YOU|KAMU)\)/gi, '').trim() || 'Citizen',
    [playerDisplayName],
  );

  const serialId = useMemo(
    () => passportRecord?.serialId || buildCitizenPassportSerial(accountKey || cleanName),
    [accountKey, cleanName, passportRecord?.serialId],
  );

  const netWorthUsd = useMemo(
    () =>
      computeCitizenPortfolioNetWorthUsd({
        solBalance,
        solUsdPrice: liveSolUsd,
        usdcBalance,
        respiteBalance,
        cercoinBalance,
        cerbuckBalance,
      }),
    [solBalance, liveSolUsd, usdcBalance, respiteBalance, cercoinBalance, cerbuckBalance],
  );

  const blinkShareUrl = useMemo(() => {
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://cerrialife.app';
    return buildCerriaBlinkShareUrl({
      origin,
      kind: 'pay',
      query: {
        item: `Tip ${cleanName} (${serialId})`,
        title: `Solana × CoinGecko Collection Pass · ${cleanName}`,
        itemId: serialId,
        amount: 0.05,
      },
    });
  }, [cleanName, serialId]);

  const solanaPayUri = useMemo(() => {
    try {
      const validRecipient =
        accountKey && accountKey.length >= 32 && !accountKey.includes('guest')
          ? accountKey
          : SOLANA_CONFIG.treasuryWallet;
      // Keep URI concise (< 180 bytes) so the Collection Pass QR stays crisp & well under the 271-byte cap
      const shortName = cleanName.slice(0, 16);
      return buildSolanaPayTransferUrl({
        recipient: validRecipient,
        amount: 0.05,
        label: 'Cerria Pass',
        message: `Tip ${shortName} (${serialId})`,
        memo: `pass:${serialId}`,
      });
    } catch {
      return '';
    }
  }, [accountKey, cleanName, serialId]);

  const qrDataUri = useMemo(() => {
    if (!solanaPayUri) return '';
    try {
      return buildSolanaPayQrDataUri(solanaPayUri, { sizePx: 148, quietZone: 4 });
    } catch {
      return '';
    }
  }, [solanaPayUri]);

  const handleCopy = async (kind: 'blink' | 'pay', text: string) => {
    if (!text) return;
    soundEngine.playUiClick();
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(kind);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard blocked in embedded preview
    }
  };

  const buildDraftRecord = (): CitizenPassportRecord => ({
    serialId,
    mintedAtIso: passportRecord?.mintedAtIso || new Date().toISOString(),
    accountKey,
    displayName: cleanName,
    theme,
    displayCurrency,
    showAchievementBadge,
    achievementTitle,
    blinkUrl: blinkShareUrl,
    solanaPayUrl: solanaPayUri,
    mintPriceRespite: mintFeeRespite,
  });

  const handleOpenCheckout = (preferredMode: 'direct' | 'qr' = 'direct') => {
    setErrorNote(null);
    setStatusNote(null);
    if (isPassLocked) {
      setErrorNote('Your Collection Pass is already minted and permanently locked (1 per wallet).');
      return;
    }
    soundEngine.playUiClick();
    setCheckoutInitialMode(preferredMode);
    setIsCheckoutOpen(true);
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[1300] flex items-center justify-center bg-slate-900/45 backdrop-blur-[6px] p-3 sm:p-5"
      data-flagship-modal="solana-store"
      role="dialog"
      aria-modal="true"
      aria-label="Solana × CoinGecko Collection Pass Event"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
    >
      <div className="relative w-full max-w-5xl max-h-[92vh] flex flex-col rounded-[26px] bg-white text-slate-900 shadow-[0_28px_80px_rgba(15,23,42,0.28)] border border-slate-200/90 overflow-hidden">
        {/* Top Iridescent Solana Accent Strip */}
        <div
          className="h-1.5 w-full shrink-0"
          style={{
            background: 'linear-gradient(90deg, #14F195 0%, #38BDF8 50%, #9945FF 100%)',
          }}
        />

        {/* Header */}
        <header className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-5 sm:px-6 py-3.5 border-b border-slate-200/80 bg-white">
          <div className="flex items-center gap-3 min-w-[240px] flex-1">
            <div className="w-9 h-9 rounded-xl overflow-hidden border border-slate-200 shadow-xs shrink-0 bg-white">
              <img
                src="/assets/aistudio/cerria_logo.webp"
                alt="Cerria"
                decoding="sync"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-base sm:text-[18px] font-bold leading-snug text-slate-900 truncate">
                Solana × CoinGecko Collection Pass Event
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 tabular-nums whitespace-nowrap">
              <Coins className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>{respiteBalance.toLocaleString('en-US', { maximumFractionDigits: 2 })} RESPITE</span>
            </div>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={onSwitchToCoinGeckoPavilion}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#ECF7DF] hover:bg-[#E1F2CD] text-xs font-bold text-[#254A0A] border border-[#BBE28F] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <img
                src="/assets/branding/coingecko-logo.svg"
                alt=""
                className="w-3.5 h-3.5 object-contain"
              />
              <span>CoinGecko: Bull vs Bear</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              aria-label="Close Collection Pass Event"
              className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200/80 border border-slate-200 flex items-center justify-center text-slate-600 hover:text-slate-900 transition-colors cursor-pointer disabled:opacity-45"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Main 2-Column Daylight Showcase Body */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Left: Interactive Collector Pass Showcase */}
          <div className="lg:col-span-7 overflow-y-auto p-5 sm:p-6 bg-gradient-to-br from-[#F7FBFA] via-white to-[#F7F4FF] border-b lg:border-b-0 lg:border-r border-slate-200/80 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-700">Live Collection Pass Preview</span>
                <span className="font-mono text-[11px] font-semibold text-slate-500">
                  {hasActivePassListing
                    ? 'Listed · 1/1'
                    : hasVerifiedPassport
                      ? 'Minted · 1/1'
                      : 'Draft · 1/Wallet'}
                </span>
              </div>

              <div className="rounded-[22px] bg-[#04070D] p-4 sm:p-5 border border-slate-900/10 shadow-[0_18px_40px_rgba(15,23,42,0.16)]">
                <CitizenPassportCardArtwork
                  displayName={cleanName}
                  avatarUrl={avatarUrl}
                  roleLabel={roleLabel}
                  serialId={serialId}
                  netWorthUsd={netWorthUsd}
                  fxRate={fxRates[displayCurrency]}
                  displayCurrency={displayCurrency}
                  theme={theme}
                  isVerified={hasVerifiedPassport}
                  showAchievementBadge={showAchievementBadge}
                  achievementTitle={achievementTitle}
                  qrDataUri={qrDataUri}
                />
              </div>

              {/* Quick Blink & QR Share Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopy('blink', blinkShareUrl)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-800 text-xs font-semibold border border-slate-200/80 transition-colors cursor-pointer"
                  >
                    {copiedKey === 'blink' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-violet-600" />
                    )}
                    <span>{copiedKey === 'blink' ? 'Blink Link Copied' : 'Copy Tip Blink'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleCopy('pay', solanaPayUri)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-800 text-xs font-semibold border border-slate-200/80 transition-colors cursor-pointer"
                  >
                    {copiedKey === 'pay' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <QrCode className="w-3.5 h-3.5 text-sky-600" />
                    )}
                    <span>{copiedKey === 'pay' ? 'Pay URI Copied' : 'Copy Solana Pay URI'}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onOpenDexSwap}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:text-violet-900 cursor-pointer transition-colors"
                >
                  <span>Open Jupiter DEX</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {statusNote && (
              <div
                role="status"
                className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-semibold text-emerald-900 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <VerifiedCitizenBadge size="sm" />
                  <span>{statusNote}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {passportRecord?.mintExplorerUrl && (
                    <a
                      href={passportRecord.mintExplorerUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-emerald-200 text-emerald-800 hover:bg-emerald-50 text-[11px] font-bold"
                    >
                      <span>Receipt</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  {onOpenPassportInMyThings && (
                    <button
                      type="button"
                      onClick={onOpenPassportInMyThings}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                    >
                      <Backpack className="w-3 h-3" />
                      <span>Open Bag</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {errorNote && (
              <div
                role="alert"
                className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-800 flex flex-wrap items-center justify-between gap-2"
              >
                <span>{errorNote}</span>
                {!walletConnected && onConnectWallet ? (
                  <button
                    type="button"
                    onClick={onConnectWallet}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold cursor-pointer"
                  >
                    <Wallet className="w-3 h-3 text-[#14F195]" />
                    <span>Connect Wallet</span>
                  </button>
                ) : !hasVerifiedPassport && respiteBalance < mintFeeRespite && onOpenWalletTopUp ? (
                  <button
                    type="button"
                    onClick={onOpenWalletTopUp}
                    className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 text-[11px] font-extrabold cursor-pointer"
                  >
                    Top Up RESPITE
                  </button>
                ) : null}
              </div>
            )}
          </div>

          {/* Right: Pass Options & Actions */}
          <aside className="lg:col-span-5 overflow-y-auto p-5 sm:p-6 bg-white flex flex-col justify-between gap-3">
            <div className="space-y-3">
              {isPassLocked && (
                <div className="rounded-xl bg-slate-900 text-white px-3.5 py-2 flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <Lock className="w-3.5 h-3.5 text-[#14F195] shrink-0" />
                    <span className="text-xs font-bold truncate">
                      {hasActivePassListing
                        ? 'Listed on Cerria Marketplace'
                        : 'Minted On-Chain Pass'}
                    </span>
                  </div>
                  <span className="font-mono text-[10.5px] font-semibold text-slate-300 shrink-0">
                    1 / Wallet
                  </span>
                </div>
              )}

              {/* Pass Edition Theme (3-Card Color Selector) */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-800">
                  Pass Edition Theme
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(Object.keys(CITIZEN_PASSPORT_THEME_META) as CitizenPassportTheme[]).map(
                    (key) => {
                      const meta = CITIZEN_PASSPORT_THEME_META[key];
                      const active = theme === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          disabled={isPassLocked}
                          onClick={() => {
                            if (isPassLocked) return;
                            soundEngine.playUiClick();
                            setTheme(key);
                          }}
                          className={`p-2 rounded-xl border text-left transition-all ${
                            isPassLocked ? 'cursor-not-allowed' : 'cursor-pointer'
                          } ${
                            active
                              ? 'border-violet-400 bg-violet-50/70 ring-2 ring-violet-200/70'
                              : isPassLocked
                                ? 'border-slate-200/70 bg-slate-50/60 opacity-55'
                                : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div className={`h-5 w-full rounded-md ${meta.swatchClass}`} />
                          <div className="mt-1.5 text-[11px] font-bold text-slate-800 truncate">
                            {meta.label}
                          </div>
                        </button>
                      );
                    },
                  )}
                </div>
              </div>

              {/* Display Currency */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-800">
                  Display Currency (Live CoinGecko FX)
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['usd', 'idr', 'myr', 'eur'] as const).map((cur) => (
                    <button
                      key={cur}
                      type="button"
                      disabled={isPassLocked}
                      onClick={() => {
                        if (isPassLocked) return;
                        soundEngine.playUiClick();
                        setDisplayCurrency(cur);
                      }}
                      className={`py-1.5 rounded-xl text-xs font-bold border transition-all ${
                        isPassLocked ? 'cursor-not-allowed' : 'cursor-pointer'
                      } ${
                        displayCurrency === cur
                          ? isPassLocked
                            ? 'bg-slate-600 text-white border-slate-600'
                            : 'bg-slate-900 text-white border-slate-900 shadow-xs'
                          : isPassLocked
                            ? 'bg-slate-50 text-slate-400 border-slate-200/70 opacity-65'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {PASSPORT_CURRENCY_CONFIG[cur].label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Featured Collector Title */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="text-xs font-bold text-slate-800">
                    Featured Collector Title
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={showAchievementBadge}
                    disabled={isPassLocked}
                    onClick={() => {
                      if (isPassLocked) return;
                      soundEngine.playUiClick();
                      setShowAchievementBadge((v) => !v);
                    }}
                    className={`relative inline-flex h-5.5 w-10 shrink-0 items-center rounded-full transition-colors ${
                      isPassLocked ? 'opacity-65 cursor-not-allowed' : 'cursor-pointer'
                    } ${
                      showAchievementBadge
                        ? 'bg-gradient-to-r from-[#14F195] to-[#9945FF]'
                        : 'bg-slate-200'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                        showAchievementBadge ? 'translate-x-5' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {showAchievementBadge && (
                  <div className="grid grid-cols-2 gap-1.5">
                    {ACHIEVEMENT_TITLES.map((title) => (
                      <button
                        key={title}
                        type="button"
                        disabled={isPassLocked}
                        onClick={() => {
                          if (isPassLocked) return;
                          soundEngine.playUiClick();
                          setAchievementTitle(title);
                        }}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border text-left transition-colors ${
                          isPassLocked ? 'cursor-not-allowed' : 'cursor-pointer'
                        } ${
                          achievementTitle === title
                            ? 'bg-violet-50 text-violet-800 border-violet-300'
                            : isPassLocked
                              ? 'bg-white text-slate-400 border-slate-200/70 opacity-65'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {title}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Event Pass Perks Summary Box */}
              <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-bold text-slate-900">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Event Perks &amp; Holder Boosts</span>
                  </div>
                  <span className="font-mono text-[11px] font-bold text-violet-700">
                    {isPassLocked ? 'Active' : `${mintFeeRespite} RESPITE`}
                  </span>
                </div>
                <p className="text-[11.5px] leading-relaxed text-slate-600">
                  Stored in your <strong className="text-slate-900">Backpack</strong>, unlocks{' '}
                  <strong className="text-slate-900">Verified Collector</strong> payouts (
                  <strong className="text-slate-900">1.95x RESPITE</strong>), and can be traded on{' '}
                  <strong className="text-slate-900">Cerria Marketplace</strong>.
                </p>
              </div>
            </div>

            {/* Primary Mint / Marketplace Actions */}
            <div className="space-y-2 pt-1">
              {!isPassLocked && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => handleOpenCheckout('direct')}
                    className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[linear-gradient(95deg,#14F195_0%,#38BDF8_48%,#9945FF_100%)] hover:brightness-105 text-slate-950 font-extrabold text-sm shadow-sm transition-all active:scale-[0.99] cursor-pointer disabled:opacity-65 px-3"
                  >
                    {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>
                      {isSubmitting
                        ? 'Confirming...'
                        : `Mint Pass · ${mintFeeRespite} RESPITE / SOL / USDC`}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => handleOpenCheckout('qr')}
                    title="Pay via Solana Pay QR from another wallet"
                    className="min-h-[44px] px-3.5 inline-flex items-center justify-center rounded-xl bg-[#0B0F17] hover:bg-slate-800 text-white border border-white/10 transition-colors cursor-pointer shrink-0 shadow-xs"
                  >
                    <SolanaPayWordmark className="text-xs text-white" />
                  </button>
                </div>
              )}

              {onOpenCerriaMarketplace && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onOpenCerriaMarketplace();
                  }}
                  className={`w-full min-h-[42px] inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
                    hasVerifiedPassport
                      ? 'bg-slate-900 hover:bg-slate-800 text-white shadow-xs'
                      : 'bg-slate-100 hover:bg-slate-200/80 border border-slate-200 text-slate-900'
                  }`}
                >
                  <Store className="w-4 h-4 text-[#14F195] shrink-0" />
                  <span>
                    {hasVerifiedPassport
                      ? 'Trade / List Pass in Cerria Marketplace'
                      : 'Browse Collection Passes in Cerria Marketplace'}
                  </span>
                </button>
              )}

              {hasVerifiedPassport &&
                (passportRecord?.mintExplorerUrl || onOpenPassportInMyThings) && (
                  <div className="grid grid-cols-2 gap-2">
                    {passportRecord?.mintExplorerUrl && (
                      <a
                        href={passportRecord.mintExplorerUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold transition-colors"
                      >
                        <span>Mint Receipt</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      </a>
                    )}

                    {onOpenPassportInMyThings && (
                      <button
                        type="button"
                        onClick={onOpenPassportInMyThings}
                        className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200/80 border border-slate-200 text-slate-800 text-xs font-bold transition-colors cursor-pointer ${
                          passportRecord?.mintExplorerUrl ? '' : 'col-span-2'
                        }`}
                      >
                        <Backpack className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                        <span>Open in Backpack</span>
                      </button>
                    )}
                  </div>
                )}
            </div>
          </aside>
        </div>

        {/* Attribution Footer */}
        <footer className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-5 sm:px-6 py-2.5 border-t border-slate-200/80 bg-white">
          <span className="text-[11px] text-slate-500">
            Live multi-currency valuation powered by CoinGecko · Solana × CoinGecko Collection Pass Event.
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <CoinGeckoAttributionBadge variant="coingecko" theme="light" compact asSpan />
          </div>
        </footer>
      </div>

      {/* Unified Cerria Pay / Solana Pay Checkout Pop-up */}
      <SolanaPayCheckoutModal
        isOpen={isCheckoutOpen}
        onClose={() => setIsCheckoutOpen(false)}
        title="Collection Pass Checkout"
        actionLabel={`Mint Solana × CoinGecko Pass #${serialId}`}
        deliveryLabel={`Backpack · ${cleanName} (1.95x Boost)`}
        badgeNote="Immutable NFT · 1/Wallet · Tradable"
        priceRespite={mintFeeRespite}
        allowRespite={true}
        defaultMode={checkoutInitialMode}
        defaultCurrency={checkoutInitialMode === 'qr' ? 'SOL' : undefined}
        recipientLabel="Cerria Treasury"
        accountDisplayName={cleanName}
        accountWalletAddress={accountKey}
        walletConnected={walletConnected}
        onConnectWallet={() => {
          setIsCheckoutOpen(false);
          onConnectWallet?.();
        }}
        onOpenWalletTopUp={() => {
          setIsCheckoutOpen(false);
          onOpenWalletTopUp?.();
        }}
        respiteBalance={respiteBalance}
        solBalance={solBalance}
        usdcBalance={usdcBalance}
        solUsdPrice={liveSolUsd}
        memoPayload={`pass:${serialId}`}
        onConfirmDirect={async (selectedCurrency) => {
          const record = buildDraftRecord();
          const res = await onMintOrUpdatePassport?.(record, true, { currency: selectedCurrency });
          if (res && res.ok === false) {
            return { ok: false, error: res.error || 'Mint transaction was cancelled.' };
          }
          soundEngine.playUiConfirm();
          setStatusNote(
            `Solana × CoinGecko Collection Pass minted with ${selectedCurrency}! Pass metadata is now permanently locked on-chain (1 per wallet).`,
          );
          return {
            ok: true,
            txHash: res?.txHash,
            explorerUrl: res?.explorerUrl,
          };
        }}
        onQrPaymentConfirmed={async (qr) => {
          const record = buildDraftRecord();
          const res = await onMintOrUpdatePassport?.(record, true, {
            currency: qr.currency,
            qrReceipt: { txHash: qr.txHash, explorerUrl: qr.explorerUrl, payer: qr.payer },
          });
          if (res && res.ok === false) {
            return { ok: false, error: res.error || 'Delivery failed after QR payment.' };
          }
          soundEngine.playUiConfirm();
          setStatusNote(
            `Solana × CoinGecko Collection Pass minted via Solana Pay QR (${qr.currency}) and delivered to ${cleanName}!`,
          );
          return { ok: true, txHash: qr.txHash, explorerUrl: qr.explorerUrl };
        }}
      />
    </div>
  );
};
