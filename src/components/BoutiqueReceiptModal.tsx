import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import { soundEngine } from '../game/audio';
import { respiteToUsd } from '../lib/solanaConfig';
import {
  downloadBoutiqueReceiptPng,
  formatReceiptDateTime,
  type CerriaOrderReceipt,
} from '../lib/orderReceipt';

export interface BoutiqueReceiptCardProps {
  receipt: CerriaOrderReceipt;
  compact?: boolean;
  onEquipNow?: () => void;
  equipLabel?: string;
  onClose?: () => void;
}

/**
 * Modern editorial online-store receipt card (zero emojis, USD-first pricing for RESPITE/Express Pay,
 * subtle Technical Details toggle, and sleek icon-based dark footer bar).
 */
export const BoutiqueReceiptCard: React.FC<BoutiqueReceiptCardProps> = ({
  receipt,
  compact = false,
  onEquipNow,
  equipLabel = 'Equip Now',
  onClose,
}) => {
  const [showTechnicalDetails, setShowTechnicalDetails] = useState(false);
  const [downloadedNotice, setDownloadedNotice] = useState(false);

  const safeItems = Array.isArray(receipt.items) ? receipt.items : [];
  const safeTotal = Number.isFinite(Number(receipt.totalAmount)) ? Number(receipt.totalAmount) : 0;
  const safeFee = Number.isFinite(Number(receipt.serviceFeeAmount))
    ? Number(receipt.serviceFeeAmount)
    : 0;
  const isRespite = receipt.currency === 'RESPITE';
  const totalUsd = isRespite ? respiteToUsd(safeTotal) : null;
  const primaryAmountLabel = isRespite
    ? `$${(totalUsd ?? 0).toFixed(2)} USD`
    : `${safeTotal.toLocaleString()} ${receipt.currency || 'CerCoins'}`;
  const secondarySettlementLabel = isRespite ? `${safeTotal.toLocaleString()} RESPITE` : null;

  const totalItemUnits = safeItems.reduce((sum, i) => sum + (Number(i?.quantity) || 1), 0);
  const isBatchOrder = safeItems.length > 1 || totalItemUnits > 1;

  const handleDownload = () => {
    soundEngine.playUiClick();
    downloadBoutiqueReceiptPng(receipt);
    setDownloadedNotice(true);
    window.setTimeout(() => setDownloadedNotice(false), 2200);
  };

  return (
    <div
      data-boutique-receipt="true"
      className={`w-full shrink-0 mx-auto rounded-2xl bg-[#FFFFFF] border border-[#E5E7EB] text-[#111111] shadow-[0_18px_48px_rgba(17,17,17,0.16)] overflow-hidden ${
        compact ? 'max-w-[520px]' : 'max-w-[448px]'
      }`}
    >
      {/* Main Editorial Content */}
      <div className={compact ? 'px-4 sm:px-6 pt-4 sm:pt-5 pb-3.5 sm:pb-4 space-y-3 sm:space-y-3.5' : 'px-6 pt-6 pb-5 space-y-4'}>
        {/* Top Brand Header (Centered Emblem + Wordmark) */}
        <div className="relative text-center space-y-0.5">
          <div className="inline-flex items-center justify-center gap-2">
            <img
              src="/assets/aistudio/cerria_logo.webp"
              alt="Cerria"
              className={compact ? 'w-5 h-5 sm:w-6 sm:h-6 rounded-md object-cover shadow-xs' : 'w-6 h-6 rounded-md object-cover shadow-xs'}
            />
            <span className={compact ? 'text-base sm:text-lg font-black tracking-[0.22em] uppercase text-[#111111]' : 'text-lg font-black tracking-[0.22em] uppercase text-[#111111]'}>
              CERRIA
            </span>
          </div>
          <div className="text-[11px] sm:text-xs font-medium text-[#6B7280] truncate">
            {receipt.storeName}
            {receipt.storeLocation &&
            !receipt.storeName.toLowerCase().includes(receipt.storeLocation.toLowerCase())
              ? ` · ${receipt.storeLocation}`
              : ''}
          </div>
          {onClose && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onClose();
              }}
              aria-label="Close receipt"
              className="absolute right-0 top-0 w-7 h-7 rounded-full bg-[#F3F4F6] hover:bg-[#E5E7EB] text-[#4B5563] flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Greeting & Headline */}
        <div className={compact ? 'space-y-1 pt-0.5' : 'space-y-1.5 pt-1'}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#111111] truncate">
              Hi {receipt.customerName || 'Cerria Resident'},
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-[10px] font-bold uppercase tracking-wider shrink-0">
              <Check className="w-2.5 h-2.5 stroke-[2.75]" aria-hidden="true" />
              <span>Paid</span>
            </span>
          </div>
          <h2
            className={
              compact
                ? 'text-[15px] sm:text-[17px] font-bold tracking-tight text-[#111111] leading-snug'
                : 'text-[17px] font-bold tracking-tight text-[#111111] leading-snug'
            }
          >
            Congratulations, your payment is complete!
          </h2>
          <p className="text-[11.5px] sm:text-xs text-[#6B7280] leading-relaxed">
            {isBatchOrder
              ? `Your batch order of ${totalItemUnits} items has been confirmed and delivered to your Wardrobe & Inventory.`
              : "We're happy to inform you that your payment has been processed and your order is confirmed. Your item is ready in your Wardrobe & Inventory."}
          </p>
        </div>

        {/* Detail Payment Box */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#111111]">Detail Payment</span>
            {isBatchOrder && (
              <span className="text-[11px] font-medium text-[#6B7280] tabular-nums">
                {totalItemUnits} items
              </span>
            )}
          </div>

          <div className="rounded-xl bg-[#F6F7F9] border border-[#ECEEF2] px-3.5 sm:px-4 py-3 space-y-2 text-[11.5px] sm:text-xs tabular-nums">
            {/* Itemized Product List */}
            <div className="space-y-2 pb-2.5 border-b border-[#E5E7EB] max-h-[184px] overflow-y-auto pr-0.5">
              {safeItems.map((item, idx) => {
                const safeSubtotal = Number.isFinite(Number(item?.subtotal))
                  ? Number(item.subtotal)
                  : 0;
                const linePriceLabel = isRespite
                  ? `$${respiteToUsd(safeSubtotal).toFixed(2)}`
                  : `${safeSubtotal.toLocaleString()} ${receipt.currency || 'CerCoins'}`;
                const subMeta = [item?.category, item?.variant, `Qty ${Number(item?.quantity) || 1}`]
                  .filter(Boolean)
                  .join(' · ');
                return (
                  <div
                    key={`${item.itemId || item.name}-${idx}`}
                    className="flex items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-white border border-[#E5E7EB] overflow-hidden flex items-center justify-center shrink-0">
                        {item.thumbnailUrl ? (
                          <img
                            src={item.thumbnailUrl}
                            alt={item.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <ShoppingBag className="w-3.5 h-3.5 text-[#6B7280]" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#111111] truncate">
                          {item.name}
                        </div>
                        <div className="text-[11px] text-[#6B7280] truncate">{subMeta}</div>
                      </div>
                    </div>
                    <span className="font-semibold text-[#111111] shrink-0">{linePriceLabel}</span>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[#6B7280]">Order Number</span>
              <span className="font-mono font-semibold text-[#111111]">{receipt.orderNumber}</span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[#6B7280]">Payment Date</span>
              <span className="font-medium text-[#111111]">
                {formatReceiptDateTime(receipt.createdAtIso)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[#6B7280]">Payment Method</span>
              <span className="font-medium text-[#111111] text-right">
                {receipt.paymentMethodLabel}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[#6B7280]">Service Fee</span>
              <span className="font-medium text-[#111111]">
                {safeFee > 0
                  ? isRespite
                    ? `$${respiteToUsd(safeFee).toFixed(2)} USD`
                    : `${safeFee.toLocaleString()} ${receipt.currency || 'CerCoins'}`
                  : 'Free / Covered'}
              </span>
            </div>

            <div className="border-t border-[#E5E7EB] pt-2.5 flex items-baseline justify-between gap-2">
              <span className="font-semibold text-[#111111]">Payment Amount</span>
              <div className="text-right">
                <div className="text-sm font-bold text-[#111111]">{primaryAmountLabel}</div>
                {secondarySettlementLabel && (
                  <div className="text-[11px] font-medium text-[#6B7280]">
                    Settled as {secondarySettlementLabel}
                  </div>
                )}
              </div>
            </div>

            {receipt.conversionNote && (
              <div className="text-[11px] text-[#6B7280] leading-snug pt-0.5">
                {receipt.conversionNote}
              </div>
            )}
          </div>
        </div>

        {/* Optional Equip Now action (kept clean above sign-off) */}
        {onEquipNow && (
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onEquipNow();
            }}
            className="w-full h-9 rounded-xl bg-[#111111] hover:bg-[#262626] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{equipLabel}</span>
          </button>
        )}

        {/* Subtle Technical Details Toggle */}
        {receipt.technicalRef && (
          <div>
            <button
              type="button"
              onClick={() => setShowTechnicalDetails((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#9CA3AF] hover:text-[#4B5563] cursor-pointer transition-colors"
            >
              <span>Technical Details</span>
              {showTechnicalDetails ? (
                <ChevronUp className="w-3 h-3" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-3 h-3" aria-hidden="true" />
              )}
            </button>

            {showTechnicalDetails && (
              <div className="mt-1.5 px-3 py-2 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] space-y-1 text-[11px] text-[#6B7280]">
                <div className="flex items-center justify-between gap-2">
                  <span>Reference</span>
                  <span className="font-mono text-[#374151] truncate max-w-[200px]">
                    {receipt.technicalRef}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span>Status</span>
                  <span className="font-medium text-[#065F46]">Paid &amp; Verified</span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Warm Editorial Sign-off */}
        <div className="text-xs text-[#6B7280] leading-relaxed space-y-0.5">
          <p>
            Thank you for choosing Cerria and being part of our community.
            {downloadedNotice ? ' Receipt image downloaded.' : ''}
          </p>
          <p className="pt-1">Sincerely,</p>
          <p className="font-semibold text-[#374151]">The Cerria Team</p>
        </div>
      </div>

      {/* Sleek Dark Rounded Footer Bar with Icon Actions */}
      <div className={compact ? 'px-3.5 sm:px-4 pb-3.5 sm:pb-4' : 'px-4 pb-4'}>
        <div className="rounded-xl bg-[#111111] px-4 py-2.5 sm:py-3 flex items-center justify-between gap-3 text-white">
          <span className="text-xs font-black tracking-[0.2em] uppercase">CERRIA</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownload}
              title={downloadedNotice ? 'Receipt Saved' : 'Download Receipt'}
              aria-label="Download Receipt"
              className="w-8 h-8 rounded-full bg-white/12 hover:bg-white/25 border border-white/15 text-white inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              {downloadedNotice ? (
                <Check className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
              ) : (
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
            {receipt.explorerUrl && (
              <a
                href={receipt.explorerUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="View Verification Record"
                aria-label="View Verification Record"
                className="w-8 h-8 rounded-full bg-white/12 hover:bg-white/25 border border-white/15 text-white inline-flex items-center justify-center transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export interface BoutiqueReceiptModalProps {
  isOpen: boolean;
  receipt: CerriaOrderReceipt | null;
  onClose: () => void;
  onEquipNow?: () => void;
  equipLabel?: string;
}

export const BoutiqueReceiptModal: React.FC<BoutiqueReceiptModalProps> = ({
  isOpen,
  receipt,
  onClose,
  onEquipNow,
  equipLabel,
}) => {
  if (!isOpen || !receipt) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Order Receipt"
      data-boutique-receipt-modal="true"
      className="fixed inset-0 z-[1600] flex items-center justify-center bg-black/65 backdrop-blur-sm p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          soundEngine.playUiClick();
          onClose();
        }
      }}
    >
      <div className="my-auto w-full flex justify-center">
        <BoutiqueReceiptCard
          receipt={receipt}
          onEquipNow={onEquipNow}
          equipLabel={equipLabel}
          onClose={onClose}
        />
      </div>
    </div>
  );
};
