/**
 * Non-crypto-friendly order receipt model, account-scoped Order History storage,
 * and boutique receipt download utility (PNG card + printable HTML/PDF view).
 */

import type { CerriaLetter } from './lettersRules';
import { getSolscanTxUrl, respiteToUsd } from './solanaConfig';

export interface OrderReceiptLineItem {
  itemId?: string;
  name: string;
  category?: string;
  variant?: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  thumbnailUrl?: string;
}

export interface CerriaOrderReceipt {
  orderNumber: string;
  accountKey: string;
  customerName: string;
  storeName: string;
  storeLocation: string;
  status: 'PAID';
  createdAtIso: string;
  items: OrderReceiptLineItem[];
  currency: 'RESPITE' | 'CerCoins';
  subtotalAmount: number;
  serviceFeeAmount: number;
  totalAmount: number;
  paymentMethodLabel: string;
  conversionNote?: string;
  /** Technical fields kept hidden behind a subtle toggle inside order detail view. */
  technicalRef?: string;
  explorerUrl?: string;
}

const ORDER_RECEIPTS_STORAGE_PREFIX = 'cerria_order_receipts_v1:';
const MAX_STORED_RECEIPTS = 100;

/** Generate a clean boutique Order Number such as `#CER-20261209-0842`. */
export function generateCerriaOrderNumber(date: Date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const rand = String(Math.floor(1000 + Math.random() * 9000));
  return `#CER-${yyyy}${mm}${dd}-${rand}`;
}

/** Map internal settlement methods into familiar, non-crypto shopping labels. */
export function formatFriendlyPaymentMethod(params: {
  settlementCurrency: 'RESPITE' | 'CerCoins';
  paidWith?: 'RESPITE' | 'SOL' | 'USDC' | 'CERCOIN';
  viaQr?: boolean;
}): { label: string; conversionNote?: string } {
  const { settlementCurrency, paidWith, viaQr } = params;
  if (settlementCurrency === 'CerCoins' || paidWith === 'CERCOIN') {
    return { label: 'CerCoins Balance' };
  }
  if (viaQr) {
    return {
      label: 'Express QR Pay',
      conversionNote: 'Automatically converted to RESPITE at checkout.',
    };
  }
  if (paidWith === 'SOL' || paidWith === 'USDC') {
    return {
      label: 'Instant Pay (Auto-Converted)',
      conversionNote: 'Automatically converted to RESPITE at checkout.',
    };
  }
  return { label: 'RESPITE Balance' };
}

export function formatReceiptDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Just now';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function normalizeStorageKey(accountKey: string): string {
  const clean = (accountKey || 'guest').trim().toLowerCase();
  return `${ORDER_RECEIPTS_STORAGE_PREFIX}${clean || 'guest'}`;
}

export function loadOrderReceiptsForAccount(accountKey: string): CerriaOrderReceipt[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(normalizeStorageKey(accountKey));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (r): r is CerriaOrderReceipt =>
        Boolean(
          r &&
            typeof r === 'object' &&
            typeof r.orderNumber === 'string' &&
            Array.isArray(r.items) &&
            typeof r.totalAmount === 'number' &&
            Number.isFinite(r.totalAmount),
        ),
    );
  } catch {
    return [];
  }
}

export function saveOrderReceiptForAccount(receipt: CerriaOrderReceipt): CerriaOrderReceipt[] {
  if (typeof window === 'undefined') return [receipt];
  const existing = loadOrderReceiptsForAccount(receipt.accountKey);
  const deduped = [
    receipt,
    ...existing.filter((r) => r.orderNumber !== receipt.orderNumber),
  ].slice(0, MAX_STORED_RECEIPTS);
  try {
    window.localStorage.setItem(normalizeStorageKey(receipt.accountKey), JSON.stringify(deduped));
  } catch {
    // Ignore storage quota errors
  }
  return deduped;
}

/** Convert an inbox letter (legacy or modern boutique receipt) into a normalized CerriaOrderReceipt. */
export function buildOrderReceiptFromLetter(letter: CerriaLetter): CerriaOrderReceipt {
  const p = letter.payload || {};
  const currency: 'RESPITE' | 'CerCoins' =
    (p.priceCurrency || '').toLowerCase().includes('cercoin') ? 'CerCoins' : 'RESPITE';
  const totalAmount =
    typeof p.priceAmount === 'number' && Number.isFinite(p.priceAmount) ? p.priceAmount : 0;
  const serviceFeeAmount =
    typeof p.serviceFeeAmount === 'number' && Number.isFinite(p.serviceFeeAmount)
      ? p.serviceFeeAmount
      : 0;
  const subtotalAmount =
    typeof p.subtotalAmount === 'number' && Number.isFinite(p.subtotalAmount)
      ? p.subtotalAmount
      : Math.max(0, totalAmount - serviceFeeAmount);

  const items: OrderReceiptLineItem[] =
    Array.isArray(p.receiptItems) && p.receiptItems.length > 0
      ? p.receiptItems
      : [
          {
            itemId: p.itemId,
            name:
              p.itemName ||
              (letter.title || 'Cerria Order')
                .replace(/^Order Receipt\s*[—-]\s*/i, '')
                .replace(/^Certificate of Ownership\s*[—-]\s*/i, ''),
            category: p.assetKind || 'Boutique Item',
            quantity: 1,
            unitPrice: subtotalAmount || totalAmount,
            subtotal: subtotalAmount || totalAmount,
          },
        ];

  const fallbackOrderNum = (() => {
    const d = new Date(letter.createdAt);
    const yyyy = Number.isNaN(d.getTime()) ? '2026' : String(d.getFullYear());
    const mm = Number.isNaN(d.getTime()) ? '01' : String(d.getMonth() + 1).padStart(2, '0');
    const dd = Number.isNaN(d.getTime()) ? '01' : String(d.getDate()).padStart(2, '0');
    const suffix = (letter.id || '0001').replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase().padStart(4, '0');
    return `#CER-${yyyy}${mm}${dd}-${suffix}`;
  })();

  const txRef = p.technicalReference || letter.txHash || p.paymentTx || undefined;
  const resolvedStoreName = p.sellerName || 'Cerria Boutique';
  const inferredLocation =
    p.storefrontLocation ||
    (resolvedStoreName.toLowerCase().includes('central')
      ? 'Central Plaza'
      : resolvedStoreName.toLowerCase().includes('harbor')
        ? 'Beachfront Harbor'
        : 'West Plaza');
  return {
    orderNumber: p.orderNumber || fallbackOrderNum,
    accountKey: letter.recipientAccount,
    customerName: p.buyerName || 'Cerria Resident',
    storeName: resolvedStoreName,
    storeLocation: inferredLocation,
    status: 'PAID',
    createdAtIso: letter.createdAt,
    items,
    currency,
    subtotalAmount,
    serviceFeeAmount,
    totalAmount,
    paymentMethodLabel: p.paymentMethodLabel || (currency === 'CerCoins' ? 'CerCoins Balance' : 'RESPITE Balance'),
    conversionNote: p.conversionNote,
    technicalRef: txRef,
    explorerUrl: p.explorerUrl || (txRef && txRef.length > 20 ? getSolscanTxUrl(txRef) : undefined),
  };
}

/**
 * Renders a crisp, high-resolution boutique receipt PNG on an offscreen canvas
 * and triggers a clean user-initiated file download.
 */
export function downloadBoutiqueReceiptPng(receipt: CerriaOrderReceipt): void {
  if (typeof document === 'undefined') return;
  const width = 840;
  const lineHeight = 56;
  const baseHeight = 560;
  const extraItemsHeight = Math.max(0, receipt.items.length - 1) * lineHeight;
  const conversionHeight = receipt.conversionNote ? 34 : 0;
  const height = baseHeight + extraItemsHeight + conversionHeight;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Soft cream card backdrop
  ctx.fillStyle = '#FAF8F4';
  ctx.fillRect(0, 0, width, height);

  // Subtle inner boutique card
  const pad = 36;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#E7E2D8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(pad, pad, width - pad * 2, height - pad * 2, 24);
  ctx.fill();
  ctx.stroke();

  const left = pad + 42;
  const right = width - pad - 42;
  let y = pad + 56;

  // Brand header
  ctx.fillStyle = '#18181B';
  ctx.font = '700 28px Georgia, serif';
  ctx.fillText('Cerria', left, y);

  // PAID badge
  ctx.fillStyle = '#ECFDF5';
  ctx.strokeStyle = '#A7F3D0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(right - 88, y - 24, 88, 30, 15);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#065F46';
  ctx.font = '700 13px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PAID', right - 44, y - 4);
  ctx.textAlign = 'left';

  y += 28;
  ctx.fillStyle = '#71717A';
  ctx.font = '500 15px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(`${receipt.storeName}  ·  ${receipt.storeLocation}`, left, y);

  ctx.textAlign = 'right';
  ctx.fillText(formatReceiptDateTime(receipt.createdAtIso), right, y);
  ctx.textAlign = 'left';

  // Divider
  y += 26;
  ctx.strokeStyle = '#ECE8DF';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(left, y);
  ctx.lineTo(right, y);
  ctx.stroke();

  // Section: Items
  y += 32;
  ctx.fillStyle = '#A1A1AA';
  ctx.font = '600 12px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('ORDER ITEMS', left, y);

  y += 26;
  for (const item of receipt.items) {
    ctx.fillStyle = '#18181B';
    ctx.font = '600 16px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(`${item.name}  x${item.quantity}`, left, y);

    ctx.textAlign = 'right';
    ctx.fillText(`${item.subtotal.toLocaleString()} ${receipt.currency}`, right, y);
    ctx.textAlign = 'left';

    y += 20;
    const subParts = [item.category, item.variant].filter(Boolean).join(' · ');
    if (subParts) {
      ctx.fillStyle = '#71717A';
      ctx.font = '400 13px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText(subParts, left, y);
    }
    y += 28;
  }

  // Divider
  ctx.strokeStyle = '#ECE8DF';
  ctx.beginPath();
  ctx.moveTo(left, y);
  ctx.lineTo(right, y);
  ctx.stroke();

  const isRespite = receipt.currency === 'RESPITE';
  const primaryTotalText = isRespite
    ? `$${respiteToUsd(receipt.totalAmount).toFixed(2)} USD`
    : `${receipt.totalAmount.toLocaleString()} ${receipt.currency}`;
  const feeText =
    receipt.serviceFeeAmount > 0
      ? isRespite
        ? `$${respiteToUsd(receipt.serviceFeeAmount).toFixed(2)} USD`
        : `${receipt.serviceFeeAmount.toLocaleString()} ${receipt.currency}`
      : 'Free / Covered';

  // Payment Breakdown
  y += 32;
  const drawRow = (label: string, value: string, bold = false) => {
    ctx.fillStyle = bold ? '#18181B' : '#52525B';
    ctx.font = `${bold ? '700 17px' : '500 15px'} -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.fillText(label, left, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#18181B';
    ctx.fillText(value, right, y);
    ctx.textAlign = 'left';
    y += bold ? 30 : 28;
  };

  drawRow('Service Fee', feeText);
  drawRow('Payment Method', receipt.paymentMethodLabel);
  drawRow('Payment Amount', primaryTotalText, true);
  if (isRespite) {
    ctx.fillStyle = '#71717A';
    ctx.font = '500 13px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`Settled as ${receipt.totalAmount.toLocaleString()} RESPITE`, right, y - 6);
    ctx.textAlign = 'left';
    y += 18;
  }

  if (receipt.conversionNote) {
    ctx.fillStyle = '#71717A';
    ctx.font = '400 13px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(receipt.conversionNote, left, y);
    y += 26;
  }

  // Footer divider
  y += 12;
  ctx.strokeStyle = '#ECE8DF';
  ctx.beginPath();
  ctx.moveTo(left, y);
  ctx.lineTo(right, y);
  ctx.stroke();

  y += 32;
  ctx.fillStyle = '#18181B';
  ctx.font = '600 14px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(`Order Number: ${receipt.orderNumber}`, left, y);

  y += 24;
  ctx.fillStyle = '#71717A';
  ctx.font = '400 13px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('Thank you for shopping in Cerria. Your items are ready in your Wardrobe & Inventory.', left, y);

  const link = document.createElement('a');
  const safeNum = receipt.orderNumber.replace(/[^a-zA-Z0-9-]/g, '');
  link.download = `Cerria-Receipt-${safeNum}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
