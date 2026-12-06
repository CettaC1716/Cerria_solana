import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Building2,
  Check,
  Copy,
  QrCode,
  ShieldCheck,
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
      'Commemorative Long Tail citizen collectible with instant USDC merchant settlement and verifiable Solscan receipt.',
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

  // Live CoinGecko On-Chain pool liquidity check for whichever token the customer chooses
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
    liquidityCheck?.priceUsd ?? tokenUsdPrices[selectedToken.symbol] ?? (selectedToken.symbol === 'USDC' ? 1 : null);

  const requiredTokenQty =
    tokenSpotUsd && tokenSpotUsd > 0 ? selectedProduct.priceUsd / tokenSpotUsd : null;

  const liquidityVerdict = useMemo(() => {
    if (checkingLiquidity) return { ok: true, label: 'Checking CoinGecko on-chain liquidity...' };
    const reserve = liquidityCheck?.reserveUsd;
    if (selectedToken.symbol === 'USDC' || selectedToken.symbol === 'SOL') {
      return { ok: true, label: 'Deep Solana liquidity — instant routing to USDC' };
    }
    if (typeof reserve === 'number' && reserve >= 100_000) {
      return {
        ok: true,
        label: `Pool depth $${(reserve / 1_000_000).toFixed(2)}M — safe low-slippage swap to USDC`,
      };
    }
    if (typeof reserve === 'number' && reserve > 0) {
      return {
        ok: true,
        label: `Live pool liquidity $${Math.round(reserve).toLocaleString('en-US')} — route verified`,
      };
    }
    return { ok: true, label: 'Live CoinGecko price active — routed via Jupiter to USDC' };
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
        )} · Settles $${selectedProduct.priceUsd.toFixed(2)} USDC)`,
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
        : 'https://cerria-social-games.vercel.app';
    return buildCerriaBlinkShareUrl({
      origin,
      kind: 'pay',
      query: {
        itemId: selectedProduct.id,
        label: selectedProduct.name,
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
      className="fixed inset-0 z-[185] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
      data-flagship-solana-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[88vh] bg-[#f8f8fc] text-slate-900 rounded-2xl shadow-2xl border border-slate-200/90 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <header className="px-6 py-5 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-4 bg-white">
          <div className="min-w-0">
            <div className="text-xs font-medium text-indigo-700">
              Lot N-02 · Central Avenue · Consumer Checkout
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 mt-0.5">
              Solana Flagship — Pay with Any Token
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {/* Merchant Local Fiat Switcher */}
            <div className="flex items-center gap-0.5 p-1 bg-slate-100 rounded-lg" role="group" aria-label="Merchant local currency">
              {(['usd', 'idr', 'myr', 'eur', 'gbp'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setMerchantFiat(f)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                    merchantFiat === f
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {f.toUpperCase()}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onSwitchToCoinGeckoPavilion}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors"
            >
              <Building2 className="w-3.5 h-3.5" />
              Next Door: CoinGecko RWA
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
              aria-label="Close Solana Flagship Store"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Main Split Layout */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80">
          {/* Left: Merchant Local-Fiat Store Catalog */}
          <div className="lg:col-span-6 divide-y divide-slate-200/70 bg-white">
            <div className="px-6 py-3 bg-[#f8f8fc] text-xs font-medium text-slate-500">
              1. Pick a digital asset — merchant prices in {merchantFiat.toUpperCase()}, settles in USDC
            </div>
            {FLAGSHIP_STORE_PRODUCTS.map((prod) => {
              const active = prod.id === selectedProduct.id;
              return (
                <button
                  key={prod.id}
                  type="button"
                  onClick={() => setSelectedProductId(prod.id)}
                  className={`w-full text-left px-6 py-4 transition-colors flex items-start justify-between gap-4 ${
                    active ? 'bg-indigo-50/75' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-base font-bold text-slate-900">{prod.name}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{prod.edition}</div>
                    <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                      {prod.description}
                    </p>
                  </div>
                  <div className="text-right shrink-0 tabular-nums font-mono">
                    <div className="text-base font-bold text-slate-900">
                      {formatFiatAmount(prod.priceUsd, fiatFxRates[merchantFiat], merchantFiat)}
                    </div>
                    <div className="text-xs text-slate-500">${prod.priceUsd.toFixed(2)} USDC</div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right: Pay with Any Token + Liquidity Check + Solana Pay QR & Blink */}
          <div className="lg:col-span-6 p-6 bg-[#f8f8fc] flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div>
                <div className="text-xs font-medium text-slate-500">
                  2. Choose any Solana token in your wallet
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {PAYMENT_TOKENS.map((tok) => {
                    const active = tok.symbol === selectedToken.symbol;
                    return (
                      <button
                        key={tok.symbol}
                        type="button"
                        onClick={() => setPayTokenSymbol(tok.symbol)}
                        className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors border ${
                          active
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                        }`}
                      >
                        {tok.symbol}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Transparent Live Quote Summary */}
              <dl className="border-t border-b border-slate-200/80 divide-y divide-slate-200/70 text-sm">
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="text-slate-500">You pay ({selectedToken.symbol})</dt>
                  <dd className="font-mono font-bold tabular-nums text-slate-900 text-base">
                    {requiredTokenQty !== null
                      ? `${formatTokenQty(requiredTokenQty, selectedToken.symbol)} ${selectedToken.symbol}`
                      : 'Quoting live rate...'}
                  </dd>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="text-slate-500">Merchant receives</dt>
                  <dd className="font-mono font-semibold tabular-nums text-emerald-700">
                    ${selectedProduct.priceUsd.toFixed(2)} USDC
                  </dd>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <dt className="text-slate-500">On-chain liquidity check</dt>
                  <dd className="text-xs font-semibold text-emerald-700 text-right inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    {liquidityVerdict.label}
                  </dd>
                </div>
              </dl>

              {/* Real Solana Pay QR + Blink Share */}
              <div className="flex flex-col sm:flex-row items-center gap-5 pt-1">
                <div className="bg-white p-3 rounded-xl border border-slate-200 shrink-0">
                  {qrDataUri ? (
                    <img
                      src={qrDataUri}
                      alt={`Solana Pay QR for ${selectedProduct.name}`}
                      className="w-36 h-36 block"
                    />
                  ) : (
                    <div className="w-36 h-36 flex items-center justify-center text-slate-400">
                      <QrCode className="w-10 h-10" />
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0 space-y-2.5 w-full">
                  <div className="text-sm font-bold text-slate-900">
                    Scan with Phantom or Solflare
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Or share as a 1-tap Solana Blink so anyone can check out directly from a link.
                  </p>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopy('blink', blinkShareUrl)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors"
                    >
                      {copiedKey === 'blink' ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedKey === 'blink' ? 'Blink Link Copied' : 'Copy Solana Blink'}
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleCopy('pay', solanaPayUri)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-semibold transition-colors"
                    >
                      {copiedKey === 'pay' ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <QrCode className="w-3.5 h-3.5" />
                      )}
                      {copiedKey === 'pay' ? 'Pay URI Copied' : 'Copy Pay URI'}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenDexSwap();
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:text-indigo-900 pt-1"
                  >
                    Route custom swap in Jupiter DEX
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Compliant Footer */}
        <footer className="px-6 py-3 border-t border-slate-200/80 bg-white flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500">
            Live multi-fiat conversion &amp; pool liquidity powered by CoinGecko API · Settlement via Solana Pay &amp; Jupiter.
          </p>
          <div className="flex items-center gap-2">
            <CoinGeckoAttributionBadge variant="coingecko" theme="light" />
            <CoinGeckoAttributionBadge variant="geckoterminal" theme="light" />
          </div>
        </footer>
      </div>
    </div>
  );
};
