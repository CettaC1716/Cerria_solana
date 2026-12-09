import {
  SOLANA_CONFIG,
  getSolanaBlinkDialUrl,
  getUsdcMintForCluster,
  isValidSolanaAddress,
  normalizeSolanaAddress,
} from './solanaConfig';
import type { SolanaCluster } from './solanaTypes';

/**
 * Solana Pay Transfer Request URL + Solana Blinks + Pure TypeScript SVG QR Code Generator.
 * Zero external QR / web3 v1 dependencies to keep the browser bundle lean.
 */

export interface SolanaPayTransferRequestParams {
  recipient: string;
  amount?: number | string;
  splToken?: string;
  reference?: string | readonly string[];
  label?: string;
  message?: string;
  memo?: string;
}

export interface ParsedSolanaPayUrl {
  recipient: string;
  /** Present when the URI is a Solana Pay Transaction Request (`solana:https%3A%2F%2F...`). */
  link?: string;
  isTransactionRequest?: boolean;
  amount?: string;
  splToken?: string;
  references: string[];
  label?: string;
  message?: string;
  memo?: string;
}

/**
 * Builds an official Solana Pay Transaction Request URI (`solana:<percent-encoded-https-url>`).
 * Per the Solana Pay specification, Transaction Requests allow mobile wallets (Phantom, Solflare,
 * Backpack) to fetch a server-built transaction via GET/POST with guaranteed `reference` & `memo`.
 */
export function buildSolanaPayTransactionRequestUrl(httpsUrl: string): string {
  const trimmed = httpsUrl.trim();
  if (!/^https:\/\/[^/\s]+/i.test(trimmed)) {
    throw new Error('Solana Pay Transaction Request link must be an absolute https:// URL.');
  }
  return `solana:${encodeURIComponent(trimmed)}`;
}

/**
 * Formats a positive finite numeric amount without scientific notation and without trailing zeros.
 */
export function formatSolanaPayAmount(amount: number | string): string {
  const num = typeof amount === 'number' ? amount : Number(String(amount).trim());
  if (!Number.isFinite(num) || num <= 0) {
    throw new Error('Solana Pay amount must be a positive finite number.');
  }
  // Up to 9 decimal places (SOL lamport precision) with trailing zeros stripped
  const fixed = num.toFixed(9);
  const trimmed = fixed.replace(/\.?0+$/, '');
  if (!trimmed || Number(trimmed) <= 0) {
    throw new Error('Solana Pay amount is too small.');
  }
  return trimmed;
}

/**
 * Builds an official Solana Pay Transfer Request URI:
 * `solana:<recipient>?amount=...&spl-token=...&reference=...&label=...&message=...&memo=...`
 */
export function buildSolanaPayTransferUrl(params: SolanaPayTransferRequestParams): string {
  const recipient = normalizeSolanaAddress(params.recipient);
  if (!isValidSolanaAddress(recipient)) {
    throw new Error('Invalid Solana Pay recipient address.');
  }

  const queryParts: string[] = [];

  if (params.amount !== undefined && params.amount !== null && String(params.amount).trim() !== '') {
    const formattedAmount = formatSolanaPayAmount(params.amount);
    queryParts.push(`amount=${encodeURIComponent(formattedAmount)}`);
  }

  if (params.splToken) {
    const mint = normalizeSolanaAddress(params.splToken);
    if (!isValidSolanaAddress(mint)) {
      throw new Error('Invalid SPL token mint address for Solana Pay.');
    }
    queryParts.push(`spl-token=${encodeURIComponent(mint)}`);
  }

  if (params.reference) {
    const refs = Array.isArray(params.reference) ? params.reference : [params.reference];
    for (const rawRef of refs) {
      const ref = normalizeSolanaAddress(rawRef);
      if (!isValidSolanaAddress(ref)) {
        throw new Error('Invalid Solana Pay reference public key.');
      }
      queryParts.push(`reference=${encodeURIComponent(ref)}`);
    }
  }

  if (params.label && params.label.trim().length > 0) {
    queryParts.push(`label=${encodeURIComponent(params.label.trim())}`);
  }

  if (params.message && params.message.trim().length > 0) {
    queryParts.push(`message=${encodeURIComponent(params.message.trim())}`);
  }

  if (params.memo && params.memo.trim().length > 0) {
    queryParts.push(`memo=${encodeURIComponent(params.memo.trim())}`);
  }

  return queryParts.length > 0 ? `solana:${recipient}?${queryParts.join('&')}` : `solana:${recipient}`;
}

export function buildSolanaPayUsdcUrl(params: {
  recipient?: string;
  amountUsdc: number | string;
  reference?: string | readonly string[];
  label?: string;
  message?: string;
  memo?: string;
  cluster?: SolanaCluster;
}): string {
  const recipient = params.recipient || SOLANA_CONFIG.treasuryWallet;
  return buildSolanaPayTransferUrl({
    recipient,
    amount: params.amountUsdc,
    splToken: getUsdcMintForCluster(params.cluster),
    reference: params.reference,
    label: params.label ?? 'Cerria City',
    message: params.message,
    memo: params.memo,
  });
}

export function buildSolanaPaySolUrl(params: {
  recipient?: string;
  amountSol: number | string;
  reference?: string | readonly string[];
  label?: string;
  message?: string;
  memo?: string;
}): string {
  const recipient = params.recipient || SOLANA_CONFIG.treasuryWallet;
  return buildSolanaPayTransferUrl({
    recipient,
    amount: params.amountSol,
    reference: params.reference,
    label: params.label ?? 'Cerria City',
    message: params.message,
    memo: params.memo,
  });
}

/**
 * Parses a Solana Pay Transfer Request (`solana:<recipient>?...`) or
 * Transaction Request (`solana:https%3A%2F%2F...`) URI back into structured fields.
 */
export function parseSolanaPayUrl(uri: string): ParsedSolanaPayUrl {
  const trimmed = uri.trim();
  if (!trimmed.toLowerCase().startsWith('solana:')) {
    throw new Error('URI must start with solana: protocol.');
  }

  const body = trimmed.slice('solana:'.length);

  // Detect Solana Pay Transaction Request (`solana:https%3A%2F%2F...` or `solana:https://...`)
  if (/^https?(%3a|:)/i.test(body)) {
    let decodedLink = body;
    try {
      decodedLink = decodeURIComponent(body);
    } catch {
      throw new Error('Malformed percent-encoding in Solana Pay Transaction Request URI.');
    }
    if (!/^https:\/\/[^/\s]+/i.test(decodedLink)) {
      throw new Error('Solana Pay Transaction Request link must be an https:// URL.');
    }
    const parsedUrl = new URL(decodedLink);
    const refs = parsedUrl.searchParams
      .getAll('reference')
      .map((r) => normalizeSolanaAddress(r))
      .filter((r) => isValidSolanaAddress(r));
    const recipientParam = normalizeSolanaAddress(parsedUrl.searchParams.get('recipient'));
    const amountParam = parsedUrl.searchParams.get('amount');
    const memoParam = parsedUrl.searchParams.get('memo');
    const labelParam = parsedUrl.searchParams.get('label');
    return {
      recipient: isValidSolanaAddress(recipientParam) ? recipientParam : '',
      link: decodedLink,
      isTransactionRequest: true,
      amount: amountParam ? formatSolanaPayAmount(amountParam) : undefined,
      references: refs,
      label: labelParam ?? undefined,
      memo: memoParam ?? undefined,
    };
  }

  const queryIndex = body.indexOf('?');
  const recipient = normalizeSolanaAddress(queryIndex >= 0 ? body.slice(0, queryIndex) : body);
  if (!isValidSolanaAddress(recipient)) {
    throw new Error('Invalid recipient in Solana Pay URI.');
  }

  const parsed: ParsedSolanaPayUrl = {
    recipient,
    references: [],
  };

  if (queryIndex < 0) {
    return parsed;
  }

  const searchParams = new URLSearchParams(body.slice(queryIndex + 1));
  const amount = searchParams.get('amount');
  if (amount !== null) {
    parsed.amount = formatSolanaPayAmount(amount);
  }

  const splToken = searchParams.get('spl-token');
  if (splToken !== null) {
    const cleanMint = normalizeSolanaAddress(splToken);
    if (!isValidSolanaAddress(cleanMint)) {
      throw new Error('Invalid spl-token mint in Solana Pay URI.');
    }
    parsed.splToken = cleanMint;
  }

  const refs = searchParams.getAll('reference');
  for (const rawRef of refs) {
    const cleanRef = normalizeSolanaAddress(rawRef);
    if (!isValidSolanaAddress(cleanRef)) {
      throw new Error('Invalid reference pubkey in Solana Pay URI.');
    }
    parsed.references.push(cleanRef);
  }

  const label = searchParams.get('label');
  if (label !== null) parsed.label = label;

  const message = searchParams.get('message');
  if (message !== null) parsed.message = message;

  const memo = searchParams.get('memo');
  if (memo !== null) parsed.memo = memo;

  return parsed;
}

/**
 * Builds a shareable Solana Blink URL (`https://dial.to/?action=solana-action:...`).
 */
export function buildSolanaBlinkUrl(actionUrl: string): string {
  const trimmed = actionUrl.trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) {
    throw new Error('Solana Blink actionUrl must be an absolute http(s) URL.');
  }
  return getSolanaBlinkDialUrl(trimmed);
}

export type CerriaBlinkKind = 'pay' | 'listing';

/**
 * Builds a Cerria Solana Action URL (`/api/actions/<kind>?...`).
 */
export function buildCerriaBlinkActionUrl(params: {
  origin?: string;
  kind: CerriaBlinkKind;
  query?: Record<string, string | number | undefined | null>;
}): string {
  const baseOrigin = (
    params.origin ||
    (typeof window !== 'undefined' ? window.location.origin : 'https://cerria.app')
  ).replace(/\/+$/, '');

  const sp = new URLSearchParams();
  if (params.query) {
    for (const [k, v] of Object.entries(params.query)) {
      if (v !== undefined && v !== null && String(v).trim().length > 0) {
        sp.set(k, String(v).trim());
      }
    }
  }
  const qs = sp.toString();
  return `${baseOrigin}/api/actions/${params.kind}${qs ? `?${qs}` : ''}`;
}

/**
 * Builds a complete `dial.to` shareable Blink URL for a Cerria listing or payment.
 */
export function buildCerriaBlinkShareUrl(params: {
  origin?: string;
  kind: CerriaBlinkKind;
  query?: Record<string, string | number | undefined | null>;
}): string {
  return buildSolanaBlinkUrl(buildCerriaBlinkActionUrl(params));
}

// ============================================================================
// Pure TypeScript QR Code Encoder (Byte mode, ECC Level L, Versions 1..12)
// Supports payloads up to 367 UTF-8 bytes — covers all Solana Pay & Blink URIs.
// ============================================================================

interface QrVersionSpec {
  version: number;
  size: number;
  totalDataCodewords: number;
  ecCodewordsPerBlock: number;
  blocks: ReadonlyArray<{ count: number; dataCodewords: number }>;
  alignmentCenters: readonly number[];
}

// ISO/IEC 18004 Table 9 — ECC Level L specs for Versions 1 through 12
const QR_VERSION_SPECS_L: readonly QrVersionSpec[] = [
  { version: 1, size: 21, totalDataCodewords: 19, ecCodewordsPerBlock: 7, blocks: [{ count: 1, dataCodewords: 19 }], alignmentCenters: [] },
  { version: 2, size: 25, totalDataCodewords: 34, ecCodewordsPerBlock: 10, blocks: [{ count: 1, dataCodewords: 34 }], alignmentCenters: [6, 18] },
  { version: 3, size: 29, totalDataCodewords: 55, ecCodewordsPerBlock: 15, blocks: [{ count: 1, dataCodewords: 55 }], alignmentCenters: [6, 22] },
  { version: 4, size: 33, totalDataCodewords: 80, ecCodewordsPerBlock: 20, blocks: [{ count: 1, dataCodewords: 80 }], alignmentCenters: [6, 26] },
  { version: 5, size: 37, totalDataCodewords: 108, ecCodewordsPerBlock: 26, blocks: [{ count: 1, dataCodewords: 108 }], alignmentCenters: [6, 30] },
  { version: 6, size: 41, totalDataCodewords: 136, ecCodewordsPerBlock: 18, blocks: [{ count: 2, dataCodewords: 68 }], alignmentCenters: [6, 34] },
  { version: 7, size: 45, totalDataCodewords: 156, ecCodewordsPerBlock: 20, blocks: [{ count: 2, dataCodewords: 78 }], alignmentCenters: [6, 22, 38] },
  { version: 8, size: 49, totalDataCodewords: 194, ecCodewordsPerBlock: 24, blocks: [{ count: 2, dataCodewords: 97 }], alignmentCenters: [6, 24, 42] },
  { version: 9, size: 53, totalDataCodewords: 232, ecCodewordsPerBlock: 30, blocks: [{ count: 2, dataCodewords: 116 }], alignmentCenters: [6, 26, 46] },
  { version: 10, size: 57, totalDataCodewords: 274, ecCodewordsPerBlock: 18, blocks: [{ count: 2, dataCodewords: 68 }, { count: 2, dataCodewords: 69 }], alignmentCenters: [6, 28, 50] },
  { version: 11, size: 61, totalDataCodewords: 324, ecCodewordsPerBlock: 20, blocks: [{ count: 4, dataCodewords: 81 }], alignmentCenters: [6, 30, 54] },
  { version: 12, size: 65, totalDataCodewords: 370, ecCodewordsPerBlock: 24, blocks: [{ count: 2, dataCodewords: 92 }, { count: 2, dataCodewords: 93 }], alignmentCenters: [6, 32, 58] },
];

// Version information bitstrings for versions 7..12 (18-bit BCH(18,6))
const QR_VERSION_INFO_BITS: Readonly<Record<number, number>> = {
  7: 0x07c94,
  8: 0x085bc,
  9: 0x09a99,
  10: 0x0a4d3,
  11: 0x0b742,
  12: 0x0c60f,
};

// Format information bitstring for ECC Level L (01) + Mask 0 (000) after XOR 0x5412
const QR_FORMAT_BITS_L_MASK0 = 0x77c4;

// GF(256) arithmetic tables for Reed-Solomon with primitive polynomial 0x11d
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function buildRsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function computeRsRemainder(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = buildRsGeneratorPoly(ecCount);
  const rem = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecCount; j++) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return rem;
}

function encodeQrCodewords(bytes: Uint8Array, spec: QrVersionSpec): Uint8Array {
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >>> i) & 1);
    }
  };

  // Byte mode indicator (0100)
  pushBits(0b0100, 4);
  // Character count indicator (8 bits for versions 1..9, 16 bits for version 10+)
  pushBits(bytes.length, spec.version <= 9 ? 8 : 16);
  for (let i = 0; i < bytes.length; i++) {
    pushBits(bytes[i], 8);
  }

  const capacityBits = spec.totalDataCodewords * 8;
  // Terminator (up to 4 zero bits)
  const terminatorLen = Math.min(4, capacityBits - bits.length);
  for (let i = 0; i < terminatorLen; i++) bits.push(0);
  // Pad to byte boundary
  while (bits.length % 8 !== 0) bits.push(0);

  const dataBytes = new Uint8Array(spec.totalDataCodewords);
  let byteIdx = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let k = 0; k < 8; k++) b = (b << 1) | bits[i + k];
    dataBytes[byteIdx++] = b;
  }

  // Pad codewords 0xEC, 0x11 alternating
  let padToggle = true;
  while (byteIdx < spec.totalDataCodewords) {
    dataBytes[byteIdx++] = padToggle ? 0xec : 0x11;
    padToggle = !padToggle;
  }

  // Split into RS blocks and compute EC codewords
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;
  for (const group of spec.blocks) {
    for (let b = 0; b < group.count; b++) {
      const slice = dataBytes.subarray(offset, offset + group.dataCodewords);
      offset += group.dataCodewords;
      dataBlocks.push(slice);
      ecBlocks.push(computeRsRemainder(slice, spec.ecCodewordsPerBlock));
    }
  }

  // Interleave data codewords, then EC codewords
  const maxDataLen = Math.max(...dataBlocks.map((blk) => blk.length));
  const out: number[] = [];
  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of dataBlocks) {
      if (i < blk.length) out.push(blk[i]);
    }
  }
  for (let i = 0; i < spec.ecCodewordsPerBlock; i++) {
    for (const blk of ecBlocks) {
      out.push(blk[i]);
    }
  }

  return new Uint8Array(out);
}

export interface QrCodeMatrix {
  version: number;
  size: number;
  modules: boolean[][];
}

/**
 * Encodes a UTF-8 string (such as a Solana Pay URI or Blink URL) into a spec-compliant
 * QR Code boolean matrix (ECC Level L, Versions 1..10, max ~271 UTF-8 bytes).
 */
export function encodeQrMatrix(payload: string): QrCodeMatrix {
  const bytes = new TextEncoder().encode(payload);
  const spec = QR_VERSION_SPECS_L.find((candidate) => {
    const headerBits = 4 + (candidate.version <= 9 ? 8 : 16);
    return headerBits + bytes.length * 8 <= candidate.totalDataCodewords * 8;
  });

  if (!spec) {
    throw new Error(`QR payload exceeds supported length (${bytes.length} bytes > 367 bytes).`);
  }

  const size = spec.size;
  const modules: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const isFunction: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false));

  const setFunction = (r: number, c: number, dark: boolean) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return;
    modules[r][c] = dark;
    isFunction[r][c] = true;
  };

  // 1. Finder patterns + separators (top-left, top-right, bottom-left)
  const drawFinder = (top: number, left: number) => {
    for (let dy = -1; dy <= 7; dy++) {
      for (let dx = -1; dx <= 7; dx++) {
        const r = top + dy;
        const c = left + dx;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const dist = Math.max(Math.abs(dx - 3), Math.abs(dy - 3));
        const dark = dist !== 2 && dist !== 4;
        setFunction(r, c, dark);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // 2. Timing patterns
  for (let i = 8; i < size - 8; i++) {
    const dark = i % 2 === 0;
    setFunction(6, i, dark);
    setFunction(i, 6, dark);
  }

  // 3. Alignment patterns
  const centers = spec.alignmentCenters;
  for (let i = 0; i < centers.length; i++) {
    for (let j = 0; j < centers.length; j++) {
      const cy = centers[i];
      const cx = centers[j];
      // Skip corners overlapping finder patterns
      if ((i === 0 && j === 0) || (i === 0 && j === centers.length - 1) || (i === centers.length - 1 && j === 0)) {
        continue;
      }
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const dist = Math.max(Math.abs(dx), Math.abs(dy));
          setFunction(cy + dy, cx + dx, dist !== 1);
        }
      }
    }
  }

  // 4. Reserve format information areas & dark module
  const drawFormatBits = (fmt: number) => {
    for (let i = 0; i <= 5; i++) setFunction(8, i, ((fmt >>> (14 - i)) & 1) === 1);
    setFunction(8, 7, ((fmt >>> 8) & 1) === 1);
    setFunction(8, 8, ((fmt >>> 7) & 1) === 1);
    setFunction(7, 8, ((fmt >>> 6) & 1) === 1);
    for (let i = 9; i < 15; i++) setFunction(14 - i, 8, ((fmt >>> (14 - i)) & 1) === 1);

    for (let i = 0; i < 8; i++) setFunction(8, size - 1 - i, ((fmt >>> i) & 1) === 1);
    for (let i = 8; i < 15; i++) setFunction(size - 15 + i, 8, ((fmt >>> i) & 1) === 1);
    setFunction(size - 8, 8, true); // Dark module
  };
  drawFormatBits(QR_FORMAT_BITS_L_MASK0);

  // 5. Version information (versions 7..10)
  const vBits = QR_VERSION_INFO_BITS[spec.version];
  if (vBits !== undefined) {
    for (let i = 0; i < 18; i++) {
      const bit = ((vBits >>> i) & 1) === 1;
      const a = Math.floor(i / 3);
      const b = size - 11 + (i % 3);
      setFunction(a, b, bit);
      setFunction(b, a, bit);
    }
  }

  // 6. Place data + EC bits in zigzag columns with Mask 0 ((r + c) % 2 === 0)
  const codewords = encodeQrCodewords(bytes, spec);
  let bitIndex = 0;
  const totalBits = codewords.length * 8;
  let upward = true;

  for (let rightCol = size - 1; rightCol >= 1; rightCol -= 2) {
    if (rightCol === 6) rightCol = 5; // Skip vertical timing column
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (let offset = 0; offset < 2; offset++) {
        const c = rightCol - offset;
        if (isFunction[r][c]) continue;
        let dark = false;
        if (bitIndex < totalBits) {
          dark = ((codewords[bitIndex >>> 3] >>> (7 - (bitIndex & 7))) & 1) === 1;
          bitIndex++;
        }
        // Apply Mask 0: invert when (r + c) % 2 === 0
        if ((r + c) % 2 === 0) {
          dark = !dark;
        }
        modules[r][c] = dark;
      }
    }
    upward = !upward;
  }

  return {
    version: spec.version,
    size,
    modules,
  };
}

export interface RenderQrSvgOptions {
  quietZone?: number;
  darkColor?: string;
  lightColor?: string;
  sizePx?: number;
}

/**
 * Renders a Solana Pay URI or arbitrary short string as a crisp, self-contained inline SVG QR code.
 */
export function renderSolanaPayQrSvg(payload: string, options?: RenderQrSvgOptions): string {
  const qr = encodeQrMatrix(payload);
  const quiet = Math.max(0, options?.quietZone ?? 4);
  const darkColor = options?.darkColor ?? '#0B1020';
  const lightColor = options?.lightColor ?? '#FFFFFF';
  const total = qr.size + quiet * 2;
  const sizePx = options?.sizePx ?? 220;

  const pathCommands: string[] = [];
  for (let r = 0; r < qr.size; r++) {
    for (let c = 0; c < qr.size; c++) {
      if (qr.modules[r][c]) {
        pathCommands.push(`M${c + quiet},${r + quiet}h1v1h-1z`);
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${sizePx}" height="${sizePx}" shape-rendering="crispEdges" role="img" aria-label="Solana Pay QR Code"><rect width="${total}" height="${total}" fill="${lightColor}" /><path d="${pathCommands.join('')}" fill="${darkColor}" /></svg>`;
}

/**
 * Converts a Solana Pay URI directly into an `<img src>`-ready SVG data URI.
 */
export function buildSolanaPayQrDataUri(payload: string, options?: RenderQrSvgOptions): string {
  const svg = renderSolanaPayQrSvg(payload, options);
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
