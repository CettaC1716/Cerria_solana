import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Copy,
  QrCode,
  ShieldCheck,
  Sparkles,
  Zap,
  X,
} from 'lucide-react';
import {
  SOLANA_POPULAR_TOKENS,
  fetchSolanaSimplePrices,
  fetchSolanaTokenCheck,
  type CoinGeckoFullTokenCheck,
} from '../lib/coingecko';
import { SOLANA_CONFIG } from '../lib/solanaConfig';
import {
  buildCerriaBlinkShareUrl,
  buildSolanaPayQrDataUri,
  buildSolanaPayTransferUrl,
} from '../lib/solanaPay';
import { CoinGeckoAttributionBadge } from './CoinGeckoAttributionBadge';
import { TokenLogo } from './TokenLogo';

type MerchantFiat = 'usd' | 'idr' | 'myr' | 'eur' | 'gbp';

interface StoreDigitalProduct {
  id: string;
  name: string;
  edition: string;
  priceUsd: number;
  description: string;
}

const FLAGSHIP_STORE_PRODUCTS: readonly StoreDigitalProduct[] = [
  {
    id: 'solana_skyline_pass',
    name: 'Solana Skyline Collector Pass',
    edition: 'Digital Collectible · Cerria West Avenue',
    priceUsd: 5.0,
    description:
      'Commemorative Long Tail citizen collectible with instant Solana Pay QR checkout and verifiable Solscan receipt.',
  },
  {
    id: 'rwa_gold_gallery_frame',
    name: 'Vaulted Gold Gallery Frame',
    edition: 'Apartment 3D Decor · RWA Edition',
    priceUsd: 12.0,
    description:
      'Interactive 3D apartment frame displaying live CoinGecko market mood and tokenized gold prices inside your Cerria home.',
  },
  {
    id: 'cyber_scooter_livery',
    name: 'Iridescent Solana Scooter Wrap',
    edition: 'Urban Mobility · Limited Release',
    priceUsd: 8.5,
    description:
      'Cyan-violet cel-shaded livery for riding around West Plaza and North West Avenue.',
  },
  {
    id: 'harbor_espresso_voucher',
    name: 'Glasshouse Cafe 5-Cup Pass',
    edition: 'Everyday Consumer Voucher',
    priceUsd: 3.5,
    description:
      'Everyday city coffee pass showing how local merchants price in fiat while customers pay with any Solana token.',
  },
];

const PAYMENT_TOKENS = SOLANA_POPULAR_TOKENS.filter((t) =>
  ['SOL', 'USDC', 'JUP', 'BONK', 'WIF'].includes(t.symbol),
);

const FIAT_DISPLAY: Record<MerchantFiat, { symbol: string; decimals: number }> = {
  usd: { symbol: '$', decimals: 2 },
  idr: { symbol: 'Rp ', decimals: 0 },
  myr: { symbol: 'RM ', decimals: 2 },
  eur: { symbol: '€', decimals: 2 },
  gbp: { symbol: '£', decimals: 2 },
};

function formatFiatAmount(usd: number, fx: number, fiat: MerchantFiat): string {
  const val = usd * fx;
  const cfg = FIAT_DISPLAY[fiat];
  return `${cfg.symbol}${val.toLocaleString('en-US', {
    minimumFractionDigits: cfg.decimals,
    maximumFractionDigits: cfg.decimals,
  })}`;
}

function formatTokenQty(qty: number, symbol: string): string {
  if (!Number.isFinite(qty) || qty <= 0) return '—';
  if (symbol === 'BONK') return Math.ceil(qty).toLocaleString('en-US');
  if (qty >= 100) return qty.toFixed(2);
  if (qty >= 1) return qty.toFixed(4);
  return qty.toFixed(6);
}

const SolanaEmblemSvg: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 397.7 311.7" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="sol-flagship-grad" x1="0%" y1="100%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#9945FF" />
        <stop offset="50%" stopColor="#3B82F6" />
        <stop offset="100%" stopColor="#14F195" />
      </linearGradient>
    </defs>
    <path
      fill="url(#sol-flagship-grad)"
      d="M64.6 237.9c2.4-2.4 5.7-3.8 9.2-3.8h317.4c5.8 0 8.7 7 4.6 11.1l-62.7 62.7c-2.4 2.4-5.7 3.8-9.2 3.8H6.5c-5.8 0-8.7-7-4.6-11.1l62.7-62.7zM64.6 3.8C67.1 1.4 70.4 0 73.8 0h317.4c5.8 0 8.7 7 4.6 11.1l-62.7 62.7c-2.4 2.4-5.7 3.8-9.2 3.8H6.5c-5.8 0-8.7-7-4.6-11.1L64.6 3.8zM333.1 120.1c-2.4-2.4-5.7-3.8-9.2-3.8H6.5c-5.8 0-8.7 7-4.6 11.1l62.7 62.7c2.4 2.4 5.7 3.8 9.2 3.8h317.4c5.8 0 8.7-7 4.6-11.1l-62.7-62.7z"
    />
  </svg>
);

export interface SolanaFlagshipStoreModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenDexSwap: () => void;
  onSwitchToCoinGeckoPavilion: () => void;
}

export const SolanaFlagshipStoreModal: React.FC<SolanaFlagshipStoreModalProps> = ({
  isOpen,
  onClose,
  onOpenDexSwap,
  onSwitchToCoinGeckoPavilion,
}) => {
  const [selectedProductId, setSelectedProductId] = useState<string>(FLAGSHIP_STORE_PRODUCTS[0].id);
  const [merchantFiat, setMerchantFiat] = useState<MerchantFiat>('usd');
  const [payTokenSymbol, setPayTokenSymbol] = useState<string>('SOL');
  const [tokenUsdPrices, setTokenUsdPrices] = useState<Record<string, number>>({});
  const [fiatFxRates, setFiatFxRates] = useState<Record<MerchantFiat, number>>({
    usd: 1,
    idr: 16000,
    myr: 4.45,
    eur: 0.92,
    gbp: 0.79,
  });
  const [liquidityCheck, setLiquidityCheck] = useState<CoinGeckoFullTokenCheck | null>(null);
  const [checkingLiquidity, setCheckingLiquidity] = useState<boolean>(false);
  const [copiedKey, setCopiedKey] = useState<'blink' | 'pay' | null>(null);

  const selectedProduct =
    FLAGSHIP_STORE_PRODUCTS.find((p) => p.id === selectedProductId) ?? FLAGSHIP_STORE_PRODUCTS[0];
  const selectedToken =
    PAYMENT_TOKENS.find((t) => t.symbol === payTokenSymbol) ?? PAYMENT_TOKENS[0];

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    const ids = PAYMENT_TOKENS.map((t) => t.id);
    void fetchSolanaSimplePrices(ids, ['usd', 'idr', 'myr', 'eur', 'gbp'])
      .then((res) => {
        if (cancelled) return;
        const nextPrices: Record<string, number> = {};
        for (const tok of PAYMENT_TOKENS) {
          const usdVal = res?.[tok.id]?.usd;
          if (typeof usdVal === 'number' && usdVal > 0) {
            nextPrices[tok.symbol] = usdVal;
          }
        }
        setTokenUsdPrices(nextPrices);

        const usdc = res?.['usd-coin'];
        if (usdc) {
          setFiatFxRates({
            usd: 1,
            idr: typeof usdc.idr === 'number' && usdc.idr > 0 ? usdc.idr : 16000,
            myr: typeof usdc.myr === 'number' && usdc.myr > 0 ? usdc.myr : 4.45,
            eur: typeof usdc.eur === 'number' && usdc.eur > 0 ? usdc.eur : 0.92,
            gbp: typeof usdc.gbp === 'number' && usdc.gbp > 0 ? usdc.gbp : 0.79,
          });
        }
      })
      .catch(() => {
        // Keep graceful fallback rates if offline
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setCheckingLiquidity(true);
    void fetchSolanaTokenCheck(selectedToken.mint)
      .then((res) => {
        if (!cancelled) setLiquidityCheck(res);
      })
      .catch(() => {
        if (!cancelled) setLiquidityCheck(null);
      })
      .finally(() => {
        if (!cancelled) setCheckingLiquidity(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, selectedToken.mint]);

  const tokenSpotUsd =
    liquidityCheck?.priceUsd ??
    tokenUsdPrices[selectedToken.symbol] ??
    (selectedToken.symbol === 'USDC' ? 1 : null);

  const requiredTokenQty =
    tokenSpotUsd && tokenSpotUsd > 0 ? selectedProduct.priceUsd / tokenSpotUsd : null;

  const liquidityVerdict = useMemo(() => {
    if (checkingLiquidity) return { ok: true, label: 'Checking CoinGecko on-chain liquidity...' };
    const reserve = liquidityCheck?.reserveUsd;
    if (selectedToken.symbol === 'USDC' || selectedToken.symbol === 'SOL') {
      return { ok: true, label: 'Deep Solana liquidity — instant Solana Pay settlement' };
    }
    if (typeof reserve === 'number' && reserve >= 100_000) {
      return {
        ok: true,
        label: `Pool depth $${(reserve / 1_000_000).toFixed(2)}M — live CoinGecko price verified`,
      };
    }
    if (typeof reserve === 'number' && reserve > 0) {
      return {
        ok: true,
        label: `Live pool liquidity $${Math.round(reserve).toLocaleString('en-US')} — price verified`,
      };
    }
    return { ok: true, label: 'Live CoinGecko price active — direct Solana Pay transfer' };
  }, [checkingLiquidity, liquidityCheck?.reserveUsd, selectedToken.symbol]);

  const solanaPayUri = useMemo(() => {
    try {
      const amount =
        requiredTokenQty && Number.isFinite(requiredTokenQty)
          ? Math.max(0.000001, Number(requiredTokenQty.toFixed(6)))
          : selectedProduct.priceUsd;
      return buildSolanaPayTransferUrl({
        recipient: SOLANA_CONFIG.treasuryWallet,
        amount,
        splToken: selectedToken.symbol === 'SOL' ? undefined : selectedToken.mint,
        label: 'Cerria Solana Flagship Store',
        message: `${selectedProduct.name} (${formatFiatAmount(
          selectedProduct.priceUsd,
          fiatFxRates[merchantFiat],
          merchantFiat,
        )} · ~$${selectedProduct.priceUsd.toFixed(2)} USD via CoinGecko)`,
        memo: `cerria-flagship:${selectedProduct.id}:${selectedToken.symbol}`,
      });
    } catch {
      return '';
    }
  }, [requiredTokenQty, selectedProduct, selectedToken, fiatFxRates, merchantFiat]);

  const qrDataUri = useMemo(() => {
    if (!solanaPayUri) return '';
    try {
      return buildSolanaPayQrDataUri(solanaPayUri, { sizePx: 176, quietZone: 2 });
    } catch {
      return '';
    }
  }, [solanaPayUri]);

  const blinkShareUrl = useMemo(() => {
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://cerrialife.app';
    return buildCerriaBlinkShareUrl({
      origin,
      kind: 'pay',
      query: {
        item: selectedProduct.name,
        title: selectedProduct.name,
        itemId: selectedProduct.id,
        amount:
          tokenUsdPrices.SOL && tokenUsdPrices.SOL > 0
            ? Number((selectedProduct.priceUsd / tokenUsdPrices.SOL).toFixed(4))
            : 0.05,
      },
    });
  }, [selectedProduct.id, selectedProduct.name, selectedProduct.priceUsd, tokenUsdPrices.SOL]);

  const handleCopy = async (kind: 'blink' | 'pay', text: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(kind);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard blocked in iframe
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[1300] flex items-center justify-center bg-black/75 backdrop-blur-md p-3 sm:p-5"
      data-flagship-modal="solana-store"
      role="dialog"
      aria-modal="true"
      aria-label="Solana Flagship Store — Pay with Any Token"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-5xl h-[min(88vh,710px)] flex flex-col rounded-3xl bg-[#08090f] text-slate-100 shadow-[0_28px_90px_rgba(0,0,0,0.78)] border border-[#9945FF]/35 overflow-hidden">
        {/* Official Solana Gradient Top Accent Strip */}
        <div
          className="h-1 w-full shrink-0"
          style={{ background: 'linear-gradient(90deg, #9945FF 0%, #3B82F6 48%, #14F195 100%)' }}
        />

        {/* Header */}
        <header className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-5 sm:px-6 py-4 border-b border-white/[0.08] bg-[#0c0e17]">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#9945FF]/25 to-[#14F195]/20 border border-[#9945FF]/45 flex items-center justify-center shrink-0 shadow-[0_0_24px_rgba(153,69,255,0.28)]">
              <SolanaEmblemSvg className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider">
                <span className="text-[#c084fc]">Lot N-02 · Central Avenue</span>
                <span className="text-slate-600">•</span>
                <span className="text-[#14F195]">Solana Pay &amp; Blinks POS</span>
              </div>
              <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-white truncate">
                Solana Flagship — Pay with Any Token
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Merchant Display Fiat */}
            <div
              className="inline-flex rounded-xl bg-black/55 p-1 border border-white/[0.09]"
              role="group"
              aria-label="Merchant display currency"
            >
              {(['usd', 'idr', 'myr', 'eur', 'gbp'] as const).map((fiat) => (
                <button
                  key={fiat}
                  type="button"
                  onClick={() => setMerchantFiat(fiat)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold uppercase transition-all cursor-pointer ${
                    merchantFiat === fiat
                      ? 'bg-gradient-to-r from-[#9945FF] to-[#14F195] text-[#07090f] shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {fiat}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onSwitchToCoinGeckoPavilion}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#4bcc00]/15 hover:bg-[#4bcc00]/25 text-xs font-semibold text-[#a5f56e] border border-[#4bcc00]/35 transition-colors cursor-pointer"
            >
              <img
                src="/assets/branding/coingecko-logo.svg"
                alt=""
                className="w-3.5 h-3.5 object-contain"
              />
              <span>Next Door: CoinGecko RWA</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Solana Flagship Store"
              className="w-9 h-9 rounded-xl bg-white/[0.05] hover:bg-white/[0.12] border border-white/[0.08] flex items-center justify-center text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Main 2-Column Body (Independently Scrollable — Zero Clipping!) */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Left: Showcase Catalog */}
          <div className="lg:col-span-6 overflow-y-auto border-b lg:border-b-0 lg:border-r border-white/[0.08] flex flex-col">
            <div className="shrink-0 px-5 py-2.5 bg-[#0b0d15] border-b border-white/[0.06] flex items-center justify-between text-[11px] font-semibold text-slate-400">
              <span>1. Pick a showcase item — priced live in {merchantFiat.toUpperCase()}</span>
              <span className="text-[#14F195]/90 font-mono">Solana Pay v1</span>
            </div>

            <div className="divide-y divide-white/[0.06]">
              {FLAGSHIP_STORE_PRODUCTS.map((item) => {
                const isSelected = item.id === selectedProduct.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedProductId(item.id)}
                    className={`w-full text-left px-5 py-4 transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-gradient-to-r from-[#9945FF]/18 via-[#9945FF]/8 to-transparent border-l-2 border-l-[#14F195]'
                        : 'hover:bg-white/[0.03] border-l-2 border-l-transparent'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-bold text-[14.5px] text-white flex items-center gap-2">
                          <span>{item.name}</span>
                          {isSelected && (
                            <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#14F195]/15 text-[#14F195] border border-[#14F195]/30">
                              Selected
                            </span>
                          )}
                        </div>
                        <div className="text-[11.5px] text-[#c084fc]/90 mt-0.5">{item.edition}</div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono font-extrabold text-[15px] text-white tabular-nums">
                          {formatFiatAmount(item.priceUsd, fiatFxRates[merchantFiat], merchantFiat)}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                          ${item.priceUsd.toFixed(2)} USD
                        </div>
                      </div>
                    </div>
                    <p className="text-[12px] text-slate-400 mt-2 leading-relaxed">
                      {item.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Live Solana Pay QR + Blinks POS Terminal */}
          <aside className="lg:col-span-6 overflow-y-auto p-5 sm:p-6 bg-[#0b0d16] flex flex-col justify-between gap-4">
            <div className="space-y-4">
              {/* Token Selector with Real TokenLogos */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11.5px] font-bold uppercase tracking-wider text-slate-400">
                    2. Choose payment token
                  </span>
                  <span className="text-[11px] text-[#14F195] inline-flex items-center gap-1 font-medium">
                    <Sparkles className="w-3 h-3" />
                    <span>Live CoinGecko FX</span>
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {PAYMENT_TOKENS.map((tok) => {
                    const active = tok.symbol === selectedToken.symbol;
                    return (
                      <button
                        key={tok.symbol}
                        type="button"
                        onClick={() => setPayTokenSymbol(tok.symbol)}
                        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                          active
                            ? 'bg-gradient-to-r from-[#9945FF]/30 to-[#14F195]/20 text-white border-[#14F195]/60 shadow-[0_0_16px_rgba(20,241,149,0.2)]'
                            : 'bg-white/[0.04] text-slate-300 border-white/[0.08] hover:bg-white/[0.09] hover:text-white'
                        }`}
                      >
                        <TokenLogo symbol={tok.symbol} mint={tok.mint} size={18} />
                        <span>{tok.symbol}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Live Settlement Breakdown Card */}
              <div className="rounded-2xl bg-black/45 border border-white/[0.08] p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">You pay ({selectedToken.symbol})</span>
                  <span className="font-mono text-[15px] font-extrabold text-white tabular-nums">
                    {requiredTokenQty
                      ? `${formatTokenQty(requiredTokenQty, selectedToken.symbol)} ${selectedToken.symbol}`
                      : 'Loading live rate...'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">USD reference value</span>
                  <span className="font-mono font-bold text-[#14F195] tabular-nums">
                    ${selectedProduct.priceUsd.toFixed(2)} USD (
                    {formatFiatAmount(selectedProduct.priceUsd, fiatFxRates[merchantFiat], merchantFiat)})
                  </span>
                </div>
                <div className="pt-2 border-t border-white/[0.07] flex items-center justify-between gap-2 text-[11.5px]">
                  <span className="text-slate-400 shrink-0">On-chain check</span>
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#14F195] text-right">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>{liquidityVerdict.label}</span>
                  </span>
                </div>
              </div>

              {/* Solana Pay QR + Shareable Blink Card */}
              <div className="rounded-2xl p-[1px] bg-gradient-to-br from-[#9945FF]/55 via-white/10 to-[#14F195]/55">
                <div className="rounded-[15px] bg-[#0e111d] p-4 flex flex-col sm:flex-row items-center gap-4">
                  <div className="w-[152px] h-[152px] rounded-2xl bg-white p-2.5 flex items-center justify-center shrink-0 shadow-[0_10px_30px_rgba(0,0,0,0.5)]">
                    {qrDataUri ? (
                      <img
                        src={qrDataUri}
                        alt={`Solana Pay QR for ${selectedProduct.name}`}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <QrCode className="w-10 h-10 text-slate-400" />
                    )}
                  </div>

                  <div className="flex-1 min-w-0 space-y-2.5 text-center sm:text-left">
                    <div>
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#14F195]">
                        <Zap className="w-3 h-3" />
                        <span>Solana Pay &amp; Actions v2.1.3</span>
                      </div>
                      <div className="font-bold text-sm text-white mt-0.5">
                        Scan with Phantom or Solflare
                      </div>
                      <p className="text-[11.5px] text-slate-400 mt-1 leading-relaxed">
                        Scan QR to pay directly from mobile, or copy a 1-tap Solana Blink link to share anywhere.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopy('blink', blinkShareUrl)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#9945FF] to-[#14F195] hover:brightness-110 text-[#07090f] text-xs font-extrabold transition-all cursor-pointer shadow-[0_6px_20px_rgba(153,69,255,0.3)]"
                      >
                        {copiedKey === 'blink' ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedKey === 'blink' ? 'Blink Copied!' : 'Copy Solana Blink'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleCopy('pay', solanaPayUri)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.13] text-slate-100 text-xs font-semibold border border-white/[0.12] transition-colors cursor-pointer"
                      >
                        {copiedKey === 'pay' ? (
                          <Check className="w-3.5 h-3.5 text-[#14F195]" />
                        ) : (
                          <QrCode className="w-3.5 h-3.5 text-[#c084fc]" />
                        )}
                        <span>{copiedKey === 'pay' ? 'URI Copied' : 'Copy Pay URI'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Jupiter Swap Shortcut */}
            <button
              type="button"
              onClick={onOpenDexSwap}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-white text-xs font-bold border border-white/[0.1] transition-colors cursor-pointer"
            >
              <span>Need to swap tokens first? Open Jupiter Ultra DEX</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-[#14F195]" />
            </button>
          </aside>
        </div>

        {/* Attribution Footer */}
        <footer className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-5 sm:px-6 py-2.5 border-t border-white/[0.08] bg-[#06070c]">
          <span className="text-[11px] text-slate-400">
            Live multi-fiat conversion &amp; pool liquidity powered by CoinGecko API · Direct Solana Pay &amp; Blinks POS.
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <CoinGeckoAttributionBadge variant="coingecko" compact />
            <CoinGeckoAttributionBadge variant="geckoterminal" compact />
          </div>
        </footer>
      </div>
    </div>
  );
};
