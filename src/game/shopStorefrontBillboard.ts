import {
  SHOP_BILLBOARD_RAW_QUAD_BY_FORM,
  type ShopBuildingFormId,
} from './cerriaCityRentalLotsRules';

export type ShopBillboardBannerTheme = 'dark' | 'cream' | 'sky' | 'rose' | 'emerald';
export type BillboardFitMode = 'cover' | 'stretch' | 'contain';

export const SHOP_BILLBOARD_WIDTH = 1024;
export const SHOP_BILLBOARD_HEIGHT = 256;

export interface BillboardImagePlacementOptions {
  fitMode?: BillboardFitMode;
  zoom?: number;
  offsetX?: number;
  offsetY?: number;
  brightness?: number;
  backdropHex?: string;
  formId?: ShopBuildingFormId;
}

export const DEFAULT_BILLBOARD_IMAGE_PLACEMENT: Required<
  Omit<BillboardImagePlacementOptions, 'formId'>
> = {
  fitMode: 'cover',
  zoom: 1,
  offsetX: 0,
  offsetY: 0,
  brightness: 1.1,
  backdropHex: '#111827',
};

export function resolveBillboardCanvasSize(formId?: ShopBuildingFormId): {
  width: number;
  height: number;
  aspectRatio: number;
} {
  if (!formId) {
    return {
      width: SHOP_BILLBOARD_WIDTH,
      height: SHOP_BILLBOARD_HEIGHT,
      aspectRatio: SHOP_BILLBOARD_WIDTH / SHOP_BILLBOARD_HEIGHT,
    };
  }
  const quad = SHOP_BILLBOARD_RAW_QUAD_BY_FORM[formId];
  const aspectRatio = quad.width / Math.max(0.1, quad.height);
  const width = SHOP_BILLBOARD_WIDTH;
  const height = Math.max(192, Math.round(width / aspectRatio / 2) * 2);
  return { width, height, aspectRatio };
}

export const SHOP_BILLBOARD_BANNER_THEMES: ReadonlyArray<{
  id: ShopBillboardBannerTheme;
  label: string;
  bgHex: string;
  borderHex: string;
  kickerHex: string;
  titleHex: string;
  subtitleHex: string;
  badgeHex: string;
}> = [
  {
    id: 'dark',
    label: 'Slate Night',
    bgHex: '#111827',
    borderHex: '#38BDF8',
    kickerHex: '#7DD3FC',
    titleHex: '#FFFFFF',
    subtitleHex: '#9CA3AF',
    badgeHex: '#0284C7',
  },
  {
    id: 'cream',
    label: 'Warm Cream',
    bgHex: '#F7F2E8',
    borderHex: '#2B1D16',
    kickerHex: '#C25E3A',
    titleHex: '#231812',
    subtitleHex: '#6E5D4F',
    badgeHex: '#C25E3A',
  },
  {
    id: 'sky',
    label: 'Cerulean Sky',
    bgHex: '#0C4A6E',
    borderHex: '#38BDF8',
    kickerHex: '#BAE6FD',
    titleHex: '#FFFFFF',
    subtitleHex: '#7DD3FC',
    badgeHex: '#0EA5E9',
  },
  {
    id: 'rose',
    label: 'Velvet Rose',
    bgHex: '#4C0519',
    borderHex: '#FB7185',
    kickerHex: '#FDA4AF',
    titleHex: '#FFF1F2',
    subtitleHex: '#FECDD3',
    badgeHex: '#E11D48',
  },
  {
    id: 'emerald',
    label: 'Forest Sage',
    bgHex: '#064E3B',
    borderHex: '#34D399',
    kickerHex: '#6EE7B7',
    titleHex: '#ECFDF5',
    subtitleHex: '#A7F3D0',
    badgeHex: '#10B981',
  },
];

export interface RenderShopBillboardBannerOptions {
  brandName: string;
  brandCategory: string;
  footerTagline?: string;
  accentHex?: string;
  bannerTheme?: ShopBillboardBannerTheme;
  formId?: ShopBuildingFormId;
}

export function resolveBillboardBannerPalette(
  bannerTheme?: ShopBillboardBannerTheme,
  formId?: ShopBuildingFormId,
  accentHex?: string,
) {
  const fallbackId: ShopBillboardBannerTheme =
    formId === 'glass_corner_3story' ? 'dark' : 'cream';
  const resolved =
    SHOP_BILLBOARD_BANNER_THEMES.find((t) => t.id === (bannerTheme ?? fallbackId)) ??
    SHOP_BILLBOARD_BANNER_THEMES[0];
  return {
    ...resolved,
    badgeHex: accentHex && /^#[0-9a-f]{6}$/i.test(accentHex) ? accentHex : resolved.badgeHex,
  };
}

export function renderShopBillboardBannerCanvas(
  canvas: HTMLCanvasElement,
  opts: RenderShopBillboardBannerOptions,
): void {
  const { width, height } = resolveBillboardCanvasSize(opts.formId);
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const palette = resolveBillboardBannerPalette(opts.bannerTheme, opts.formId, opts.accentHex);

  ctx.fillStyle = palette.bgHex;
  ctx.fillRect(0, 0, width, height);

  const inset = Math.round(height * 0.055);
  ctx.strokeStyle = palette.borderHex;
  ctx.lineWidth = Math.max(6, Math.round(height * 0.032));
  ctx.strokeRect(inset, inset, width - inset * 2, height - inset * 2);

  // Accent emblem circle on right
  const cy = height * 0.5;
  const radius = Math.round(height * 0.23);
  const cx = width - Math.round(width * 0.11);
  ctx.fillStyle = palette.badgeHex;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = Math.max(3, Math.round(height * 0.015));
  ctx.beginPath();
  ctx.arc(cx, cy, Math.round(radius * 0.74), 0, Math.PI * 2);
  ctx.stroke();

  const safeKicker = (opts.brandCategory || 'STOREFRONT').trim().toUpperCase().slice(0, 32);
  const safeTitle = (opts.brandName || 'My Storefront').trim().slice(0, 24);
  const safeSub = (opts.footerTagline || 'CERRIA COMMERCIAL AVENUE · STOREFRONT')
    .trim()
    .toUpperCase()
    .slice(0, 44);

  const padX = Math.round(width * 0.055);
  const kickerSize = Math.round(height * 0.095);
  const titleSize = Math.round(height * 0.24);
  const subSize = Math.round(height * 0.08);

  ctx.fillStyle = palette.kickerHex;
  ctx.font = `bold ${kickerSize}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillText(safeKicker, padX, Math.round(height * 0.31));

  ctx.fillStyle = palette.titleHex;
  ctx.font = `bold ${titleSize}px "Playfair Display", Georgia, serif`;
  ctx.fillText(safeTitle, padX, Math.round(height * 0.61), width - padX - radius * 2.7);

  ctx.fillStyle = palette.subtitleHex;
  ctx.font = `600 ${subSize}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillText(safeSub, padX, Math.round(height * 0.81));
}

export function createShopBillboardBannerDataUrl(
  opts: RenderShopBillboardBannerOptions,
): string | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  renderShopBillboardBannerCanvas(canvas, opts);
  return canvas.toDataURL('image/png');
}

export async function readBillboardSourceImageDataUrl(file: File): Promise<string> {
  if (!file || !file.type.startsWith('image/')) {
    throw new Error('Please choose a valid PNG, JPG, or WebP image file.');
  }
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read selected image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to decode selected image.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Renders any source image URL/data-URL onto a high-resolution panoramic billboard canvas
 * matching the target building's exact rooftop frame dimensions, with owner controls
 * for fit mode ('cover' | 'stretch' | 'contain'), zoom, X/Y framing offset, and brightness.
 */
export async function renderBillboardImageFromSource(
  sourceUrl: string,
  options?: BillboardImagePlacementOptions,
): Promise<string> {
  const { width, height } = resolveBillboardCanvasSize(options?.formId);
  const fitMode: BillboardFitMode = options?.fitMode ?? DEFAULT_BILLBOARD_IMAGE_PLACEMENT.fitMode;
  const zoom = Math.max(1, Math.min(2.5, Number.isFinite(options?.zoom) ? Number(options?.zoom) : 1));
  const offsetX = Math.max(-1, Math.min(1, Number.isFinite(options?.offsetX) ? Number(options?.offsetX) : 0));
  const offsetY = Math.max(-1, Math.min(1, Number.isFinite(options?.offsetY) ? Number(options?.offsetY) : 0));
  const brightness = Math.max(
    0.7,
    Math.min(1.6, Number.isFinite(options?.brightness) ? Number(options?.brightness) : DEFAULT_BILLBOARD_IMAGE_PLACEMENT.brightness),
  );
  const backdropHex = options?.backdropHex || DEFAULT_BILLBOARD_IMAGE_PLACEMENT.backdropHex;

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    if (!sourceUrl.startsWith('data:') && !sourceUrl.startsWith('blob:')) {
      el.crossOrigin = 'anonymous';
    }
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Failed to decode selected image.'));
    el.src = sourceUrl;
  });

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is unavailable.');

  ctx.fillStyle = backdropHex;
  ctx.fillRect(0, 0, width, height);

  const srcW = Math.max(1, img.naturalWidth || img.width);
  const srcH = Math.max(1, img.naturalHeight || img.height);

  ctx.save();
  if (Math.abs(brightness - 1) > 0.01) {
    ctx.filter = `brightness(${brightness.toFixed(2)})`;
  }

  if (fitMode === 'stretch') {
    // Stretch full frame edge-to-edge (zoom/offset still allow optional tightening inside frame)
    const drawW = width * zoom;
    const drawH = height * zoom;
    const dx = (width - drawW) * (0.5 - offsetX * 0.5);
    const dy = (height - drawH) * (0.5 - offsetY * 0.5);
    ctx.drawImage(img, 0, 0, srcW, srcH, dx, dy, drawW, drawH);
  } else if (fitMode === 'contain') {
    const baseScale = Math.min(width / srcW, height / srcH);
    const scale = baseScale * zoom;
    const drawW = srcW * scale;
    const drawH = srcH * scale;
    const dx =
      drawW >= width
        ? (width - drawW) * (0.5 - offsetX * 0.5)
        : (width - drawW) * 0.5 + offsetX * ((width - drawW) * 0.5);
    const dy =
      drawH >= height
        ? (height - drawH) * (0.5 - offsetY * 0.5)
        : (height - drawH) * 0.5 + offsetY * ((height - drawH) * 0.5);
    ctx.drawImage(img, 0, 0, srcW, srcH, dx, dy, drawW, drawH);
  } else {
    // 'cover' — edge-to-edge full frame fill with proportional scaling & crop pan
    const baseScale = Math.max(width / srcW, height / srcH);
    const scale = baseScale * zoom;
    const drawW = srcW * scale;
    const drawH = srcH * scale;
    const dx = (width - drawW) * (0.5 - offsetX * 0.5);
    const dy = (height - drawH) * (0.5 - offsetY * 0.5);
    ctx.drawImage(img, 0, 0, srcW, srcH, dx, dy, drawW, drawH);
  }
  ctx.restore();

  return canvas.toDataURL('image/jpeg', 0.92);
}

/**
 * Normalizes an owner-uploaded image file (PNG/JPG/WebP) onto a crisp building-matched
 * billboard canvas so it fits the 3D rooftop billboard frame edge-to-edge and stays
 * lightweight in localStorage.
 */
export async function processUploadedBillboardImageFile(
  file: File,
  options?: BillboardImagePlacementOptions,
): Promise<string> {
  if (!file || !file.type.startsWith('image/')) {
    throw new Error('Please choose a valid PNG, JPG, or WebP image file.');
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    return await renderBillboardImageFromSource(objectUrl, options);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
