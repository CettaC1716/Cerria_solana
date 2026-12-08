import React, { useEffect, useState } from 'react';
import type { CafeMenuItemId } from '../game/cerriaCafeRules';
import type { CentralPlazaSpecialGiftSpec } from '../game/npcGiftEngine';
import type { CentralPlazaGiftPreviewKind } from '../game/shopStorefrontCatalogEngine';
import {
  getCachedCafeFoodThumbnail,
  getCachedSpecialGiftThumbnail,
  renderCafeFoodThumbnailAsync,
  renderSpecialGiftThumbnailAsync,
} from './giftAndFood3dThumbnail';

export type GiftVisualKind =
  | 'caramel_latte'
  | 'hot_mocha'
  | 'iced_latte'
  | 'espresso'
  | 'croissant'
  | 'sandwich'
  | 'cinnamon_roll'
  | 'donut'
  | 'muffin'
  | 'rose_bouquet'
  | 'sunflower_bouquet'
  | 'lavender_bouquet'
  | 'macaron'
  | 'truffle'
  | 'tea_set'
  | 'cooked_dish'
  | 'gift_box';

export function resolveGiftVisualKindFromCafeId(cafeId: CafeMenuItemId): GiftVisualKind {
  switch (cafeId) {
    case 'iced_latte':
      return 'iced_latte';
    case 'hot_mocha':
      return 'hot_mocha';
    case 'espresso':
      return 'espresso';
    case 'croissant':
      return 'croissant';
    case 'sandwich':
      return 'sandwich';
    case 'cinnamon_roll':
      return 'cinnamon_roll';
    case 'donut':
      return 'donut';
    case 'muffin':
      return 'muffin';
    case 'latte':
    default:
      return 'caramel_latte';
  }
}

export function resolveGiftVisualKindFromPreviewGiftKind(
  previewKind: CentralPlazaSpecialGiftSpec['previewGiftKind'],
): GiftVisualKind {
  switch (previewKind) {
    case 'rose_bouquet':
      return 'rose_bouquet';
    case 'sunflower_bouquet':
      return 'sunflower_bouquet';
    case 'lavender_bouquet':
      return 'lavender_bouquet';
    case 'macaron_box':
      return 'macaron';
    case 'truffle_box':
      return 'truffle';
    case 'tea_set':
      return 'tea_set';
    default:
      return 'gift_box';
  }
}

export function resolveGiftVisualKindFromStoreItem(item: {
  previewCafeFoodId?: CafeMenuItemId;
  previewGiftKind?: CentralPlazaSpecialGiftSpec['previewGiftKind'];
}): GiftVisualKind | null {
  if (item.previewCafeFoodId) {
    return resolveGiftVisualKindFromCafeId(item.previewCafeFoodId);
  }
  if (item.previewGiftKind) {
    return resolveGiftVisualKindFromPreviewGiftKind(item.previewGiftKind);
  }
  return null;
}

export interface GiftItemArtworkProps {
  kind: GiftVisualKind;
  uid: string;
  className?: string;
}

function resolve3dTargetFromVisualKind(
  kind: GiftVisualKind,
):
  | { type: 'gift'; giftKind: CentralPlazaGiftPreviewKind }
  | { type: 'cafe'; cafeFoodId: CafeMenuItemId }
  | null {
  switch (kind) {
    case 'rose_bouquet':
    case 'sunflower_bouquet':
    case 'lavender_bouquet':
    case 'tea_set':
      return { type: 'gift', giftKind: kind };
    case 'macaron':
      return { type: 'gift', giftKind: 'macaron_box' };
    case 'truffle':
      return { type: 'gift', giftKind: 'truffle_box' };
    case 'caramel_latte':
      return { type: 'cafe', cafeFoodId: 'latte' };
    case 'hot_mocha':
    case 'iced_latte':
    case 'espresso':
    case 'croissant':
    case 'sandwich':
    case 'cinnamon_roll':
    case 'donut':
    case 'muffin':
      return { type: 'cafe', cafeFoodId: kind };
    default:
      return null;
  }
}

export const GiftItemArtwork: React.FC<GiftItemArtworkProps> = ({
  kind,
  uid,
  className = 'w-11 h-11 drop-shadow-[0_3px_6px_rgba(0,0,0,0.35)]',
}) => {
  const target3d = resolve3dTargetFromVisualKind(kind);
  const [thumb3dUrl, setThumb3dUrl] = useState<string | null>(() => {
    if (!target3d) return null;
    return target3d.type === 'gift'
      ? getCachedSpecialGiftThumbnail(target3d.giftKind)
      : getCachedCafeFoodThumbnail(target3d.cafeFoodId);
  });

  useEffect(() => {
    if (!target3d) {
      setThumb3dUrl(null);
      return;
    }
    const cached =
      target3d.type === 'gift'
        ? getCachedSpecialGiftThumbnail(target3d.giftKind)
        : getCachedCafeFoodThumbnail(target3d.cafeFoodId);
    if (cached) {
      setThumb3dUrl(cached);
      return;
    }
    setThumb3dUrl(null);
    let cancelled = false;
    const promise =
      target3d.type === 'gift'
        ? renderSpecialGiftThumbnailAsync(target3d.giftKind)
        : renderCafeFoodThumbnailAsync(target3d.cafeFoodId);
    void promise.then((url) => {
      if (!cancelled && url) {
        setThumb3dUrl(url);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [kind]);

  if (thumb3dUrl) {
    return (
      <img
        src={thumb3dUrl}
        alt=""
        aria-hidden="true"
        draggable={false}
        className={`${className} object-contain`}
      />
    );
  }

  const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '_');
  const g = (name: string) => `gift_${safeUid}_${name}`;

  switch (kind) {
    case 'caramel_latte':
      return (
        <svg viewBox="0 0 64 64" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={g('cup')} x1="14" y1="24" x2="46" y2="52" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFF8EE" />
              <stop offset="55%" stopColor="#F3E2CE" />
              <stop offset="100%" stopColor="#D6B999" />
            </linearGradient>
            <linearGradient id={g('foam')} x1="16" y1="22" x2="44" y2="30" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#D98A3C" />
              <stop offset="50%" stopColor="#F6C88C" />
              <stop offset="100%" stopColor="#B86624" />
            </linearGradient>
          </defs>
          <ellipse cx="30" cy="54" rx="19" ry="4.2" fill="#000000" fillOpacity="0.22" />
          <ellipse cx="30" cy="51.2" rx="18.5" ry="4.4" fill="#E8D4BE" />
          <ellipse cx="30" cy="50.4" rx="14.5" ry="2.8" fill="#FFF7EC" />
          <path
            d="M23 18.5c0-3 2.5-3.8 2.5-6.5M30 16.5c0-3.2 2.6-4.2 2.6-7M37 18.5c0-2.8 2.2-3.6 2.2-6"
            stroke="#E5A852"
            strokeWidth="1.9"
            strokeLinecap="round"
            opacity="0.78"
          />
          <path d="M44.5 30.5h4.2a5.8 5.8 0 0 1 0 11.6h-5.2" stroke="#E5CEB4" strokeWidth="3.6" strokeLinecap="round" />
          <path d="M44.8 30.5h3.7a5.4 5.4 0 0 1 0 10.8h-4.6" stroke="#FFF7EC" strokeWidth="1.4" strokeLinecap="round" opacity="0.75" />
          <path
            d="M14.5 26.5h31l-2.4 16.2a10.5 10.5 0 0 1-10.4 9H27.3a10.5 10.5 0 0 1-10.4-9l-2.4-16.2Z"
            fill={`url(#${g('cup')})`}
            stroke="#C5A382"
            strokeWidth="0.9"
          />
          <path d="M18.6 31.5l1.6 11.4a4 4 0 0 0 2.5 3.1" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" opacity="0.75" />
          <ellipse cx="30" cy="26.5" rx="15.5" ry="4.8" fill="#FFF9F2" stroke="#D8BC9F" strokeWidth="0.8" />
          <ellipse cx="30" cy="26.5" rx="13.2" ry="3.5" fill={`url(#${g('foam')})`} />
          <path
            d="M30 28.5c-2.6-1.4-4-2.8-2.7-3.8 1-.7 2.2-.2 2.7.7.5-.9 1.7-1.4 2.7-.7 1.3 1-.1 2.4-2.7 3.8Z"
            fill="#FFFDF8"
            opacity="0.94"
          />
          <path d="M21 26.8c2.2 1.2 4.4-1.2 6.8 0M34.5 26.3c1.8.8 3.2-.6 4.6.3" stroke="#9A4E16" strokeWidth="1.2" strokeLinecap="round" opacity="0.8" />
        </svg>
      );

    case 'hot_mocha':
      return (
        <svg viewBox="0 0 64 64" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={g('mug')} x1="15" y1="26" x2="45" y2="54" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#C85A53" />
              <stop offset="55%" stopColor="#9E3B37" />
              <stop offset="100%" stopColor="#6D2422" />
            </linearGradient>
            <linearGradient id={g('cream')} x1="20" y1="12" x2="42" y2="28" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#F5E6D8" />
            </linearGradient>
          </defs>
          <ellipse cx="30" cy="54.5" rx="16.5" ry="3.6" fill="#000000" fillOpacity="0.24" />
          <path d="M44 31.5h4.2a5.8 5.8 0 0 1 0 11.6H44" stroke="#A63F3A" strokeWidth="4" strokeLinecap="round" />
          <path d="M44.5 31.5h3.5a5.4 5.4 0 0 1 0 10.8h-3.5" stroke="#E59891" strokeWidth="1.2" strokeLinecap="round" opacity="0.65" />
          <rect x="15.5" y="26.5" width="29" height="27" rx="7" fill={`url(#${g('mug')})`} />
          <path d="M19.5 31v17" stroke="#F8C8C4" strokeWidth="2.2" strokeLinecap="round" opacity="0.45" />
          <ellipse cx="30" cy="26.8" rx="14.5" ry="4" fill="#4A2419" />
          <path
            d="M18.5 26.5c0-3.2 4.5-5 11.5-5s11.5 1.8 11.5 5c0 2-4.8 3.2-11.5 3.2s-11.5-1.2-11.5-3.2Z"
            fill={`url(#${g('cream')})`}
            stroke="#DFCBB8"
            strokeWidth="0.8"
          />
          <path d="M21.5 22.5c0-2.8 3.6-4.4 8.5-4.4s8.5 1.6 8.5 4.4c0 1.6-3.8 2.6-8.5 2.6s-8.5-1-8.5-2.6Z" fill="#FFFDF9" stroke="#E8D8C8" strokeWidth="0.7" />
          <path d="M25.2 18.6c.4-3 2.5-5.6 5.4-6.4-.8 2.2.8 3.3 3 4.8 1.4 1 .7 2.8-3.6 2.8-2.8 0-5-.4-4.8-1.2Z" fill="#FFFFFF" stroke="#E8D8C8" strokeWidth="0.6" />
          <path d="M22 24.5c2.2-1.8 4.4 1.6 7-1.2 2.4-2.5 5.2 1.8 8.2-.4" stroke="#5A2A1C" strokeWidth="1.9" strokeLinecap="round" />
          <circle cx="27.5" cy="18.2" r="1.1" fill="#6F3422" />
          <circle cx="32.2" cy="20.4" r="1" fill="#6F3422" />
          <circle cx="24.2" cy="21.5" r="0.9" fill="#6F3422" />
          <path d="M30 44.5c-3.5-2.3-5.2-4.4-3.7-6.1 1.2-1.3 2.8-.6 3.7.7.9-1.3 2.5-2 3.7-.7 1.5 1.7-.2 3.8-3.7 6.1Z" fill="#FCE7E5" opacity="0.9" />
        </svg>
      );

    case 'espresso':
      return (
        <svg viewBox="0 0 64 64" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={g('demi')} x1="18" y1="27" x2="44" y2="50" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#475569" />
              <stop offset="50%" stopColor="#262E3D" />
              <stop offset="100%" stopColor="#141821" />
            </linearGradient>
            <linearGradient id={g('crema')} x1="20" y1="26" x2="42" y2="32" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#D97706" />
              <stop offset="50%" stopColor="#92400E" />
              <stop offset="100%" stopColor="#451A03" />
            </linearGradient>
          </defs>
          <ellipse cx="30" cy="53" rx="18" ry="4" fill="#000000" fillOpacity="0.25" />
          <ellipse cx="30" cy="50.4" rx="17.5" ry="4.2" fill="#334155" />
          <ellipse cx="30" cy="49.7" rx="13.5" ry="2.5" fill="#475569" />
          <path d="M26 21.5c0-2.8 2.2-3.5 2.2-6M33 19.5c0-3 2.3-3.8 2.3-6.5" stroke="#D97706" strokeWidth="1.9" strokeLinecap="round" opacity="0.8" />
          <path d="M42.5 32.5h3.5a4.6 4.6 0 0 1 0 9.2h-4.2" stroke="#475569" strokeWidth="3.4" strokeLinecap="round" />
          <path d="M17.5 28.5h25l-2 13.5a8.5 8.5 0 0 1-8.4 7.3h-4.2a8.5 8.5 0 0 1-8.4-7.3l-2-13.5Z" fill={`url(#${g('demi')})`} />
          <path d="M21 33l1.3 9.2" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" opacity="0.55" />
          <ellipse cx="30" cy="28.5" rx="12.5" ry="3.8" fill="#F59E0B" opacity="0.88" />
          <ellipse cx="30" cy="28.5" rx="11.2" ry="3.1" fill={`url(#${g('crema')})`} />
          <ellipse cx="28" cy="28" rx="4.2" ry="1.1" fill="#FCD34D" opacity="0.55" />
        </svg>
      );

    case 'iced_latte':
      return (
        <svg viewBox="0 0 64 64" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={g('iced')} x1="20" y1="22" x2="44" y2="56" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#92400E" />
              <stop offset="42%" stopColor="#D98A46" />
              <stop offset="78%" stopColor="#F5E1C8" />
              <stop offset="100%" stopColor="#FFF7ED" />
            </linearGradient>
          </defs>
          <ellipse cx="32" cy="56.5" rx="13.5" ry="3" fill="#000000" fillOpacity="0.22" />
          <path d="M39.5 7.5 34.5 23" stroke="#0284C7" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M39.5 7.5 34.5 23" stroke="#BAE6FD" strokeWidth="1" strokeLinecap="round" opacity="0.85" />
          <path d="M19 21.5a13 10.5 0 0 1 26 0H19Z" fill="#BAE6FD" fillOpacity="0.35" stroke="#7DD3FC" strokeWidth="1.5" />
          <path
            d="M19.5 22h25l-3.4 31a3.2 3.2 0 0 1-3.2 2.8H26.1a3.2 3.2 0 0 1-3.2-2.8L19.5 22Z"
            fill={`url(#${g('iced')})`}
            stroke="#93C5FD"
            strokeWidth="1.4"
            strokeOpacity="0.8"
          />
          <path d="M21.2 38.5c3.5-2.8 7 2.2 10.8-.6 3.5-2.6 6.8 1.8 10.6-.4" stroke="#FFFBF5" strokeWidth="2.4" strokeLinecap="round" opacity="0.78" />
          <rect x="24" y="25.5" width="7.2" height="7.2" rx="1.8" transform="rotate(-10 24 25.5)" fill="#E0F2FE" fillOpacity="0.65" stroke="#FFFFFF" strokeWidth="1.1" />
          <rect x="33" y="29" width="6.8" height="6.8" rx="1.8" transform="rotate(14 33 29)" fill="#E0F2FE" fillOpacity="0.58" stroke="#FFFFFF" strokeWidth="1.1" />
          <path d="M23.5 19.5c.8-4.2 4.6-6.2 8.2-5.4-.8 4.2-4.4 6.2-8.2 5.4Z" fill="#34D399" stroke="#059669" strokeWidth="1" />
          <rect x="17.5" y="20.2" width="29" height="3.2" rx="1.6" fill="#BAE6FD" stroke="#7DD3FC" strokeWidth="0.8" />
          <path d="M23 26l2.2 24" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" opacity="0.5" />
        </svg>
      );

    case 'croissant':
      return (
        <svg viewBox="0 0 64 64" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={g('cr1')} x1="14" y1="16" x2="50" y2="48" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FDE08D" />
              <stop offset="48%" stopColor="#E69A32" />
              <stop offset="100%" stopColor="#A65514" />
            </linearGradient>
            <linearGradient id={g('cr2')} x1="22" y1="14" x2="42" y2="44" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FEF0B8" />
              <stop offset="55%" stopColor="#F0AC42" />
              <stop offset="100%" stopColor="#B8621B" />
            </linearGradient>
          </defs>
          <ellipse cx="32" cy="51.5" rx="22" ry="4.2" fill="#000000" fillOpacity="0.22" />
          <path d="M9.5 43.5c-.8-4.5 2.5-9.5 7.5-11.5l5 12.2c-4.5 2.5-11.6 3.5-12.5-.7Z" fill={`url(#${g('cr1')})`} stroke="#8A440E" strokeWidth="1.2" />
          <path d="M54.5 43.5c.8-4.5-2.5-9.5-7.5-11.5l-5 12.2c4.5 2.5 11.6 3.5 12.5-.7Z" fill={`url(#${g('cr1')})`} stroke="#8A440E" strokeWidth="1.2" />
          <path d="M14.5 34.5c2.2-7.5 6.8-12 11.5-13l1.5 21.8c-5.2.8-10.6-1.2-13-8.8Z" fill={`url(#${g('cr1')})`} stroke="#8A440E" strokeWidth="1.2" />
          <path d="M49.5 34.5c-2.2-7.5-6.8-12-11.5-13l-1.5 21.8c5.2.8 10.6-1.2 13-8.8Z" fill={`url(#${g('cr1')})`} stroke="#8A440E" strokeWidth="1.2" />
          <path d="M22.5 22.5c2.8-4.6 6.2-6.8 9.5-6.8s6.7 2.2 9.5 6.8c2 4.5 1.8 14.5-1 20.5-3.2 2.4-13.8 2.4-17 0-2.8-6-3-16-1-20.5Z" fill={`url(#${g('cr2')})`} stroke="#8A440E" strokeWidth="1.3" />
          <path d="M27.5 20.5c2.8-1.4 6.2-1.4 9 0" stroke="#FFFBEB" strokeWidth="2.4" strokeLinecap="round" opacity="0.82" />
          <path d="M18.8 28.5c1.4-2.2 3-3.6 4.8-4.4M45.2 28.5c-1.4-2.2-3-3.6-4.8-4.4" stroke="#FEF3C7" strokeWidth="1.8" strokeLinecap="round" opacity="0.65" />
        </svg>
      );

    case 'sandwich':
      return (
        <svg viewBox="0 0 64 64" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={g('bread')} x1="12" y1="20" x2="52" y2="48" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FDE68A" />
              <stop offset="100%" stopColor="#D99B43" />
            </linearGradient>
          </defs>
          <ellipse cx="32" cy="54" rx="21" ry="4" fill="#000000" fillOpacity="0.22" />
          <path d="M15 47 34 19l19 28H15Z" fill="#B4762A" stroke="#784715" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M11 49 30 22l22 27H11Z" fill="#D99B43" stroke="#854D17" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M14 46.5 30 25l18.5 21.5H14Z" fill={`url(#${g('bread')})`} />
          <rect x="11.5" y="45" width="40" height="4.2" rx="2" fill="#FDE68A" stroke="#B4762A" strokeWidth="1.2" />
          <rect x="14" y="41.2" width="35" height="3.8" rx="1.9" fill="#EF4444" />
          <path d="M18 41.5 25 46l7-4.5H18ZM34 41.5 41 45.8l6.5-4.3H34Z" fill="#FACC15" />
          <path
            d="M12.5 40.5c2.8-2.4 5.2 2 8.2-.2 3-2.2 5.4 2 8.4-.2 3-2.2 5.4 2 8.4-.2 3-2.2 5.2 2 8.2-.2 2-1.4 3.4.2 4.8.8"
            stroke="#22C55E"
            strokeWidth="3.6"
            strokeLinecap="round"
          />
          <path
            d="M12.5 40.2c2.8-2 5.2 1.8 8.2-.2 3-2 5.4 1.8 8.4-.2 3-2 5.4 1.8 8.4-.2 3-2 5.2 1.8 8.2-.2"
            stroke="#86EFAC"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          <path d="M31.5 11.5 30.5 25" stroke="#D99B43" strokeWidth="2" strokeLinecap="round" />
          <circle cx="31.5" cy="14" r="3.6" fill="#65A30D" stroke="#365314" strokeWidth="1.1" />
          <circle cx="32.2" cy="13.4" r="1.2" fill="#EF4444" />
        </svg>
      );

    case 'cinnamon_roll':
      return (
        <svg viewBox="0 0 64 64" className={className} fill="none" aria-hidden="true">
          <defs>
            <radialGradient id={g('roll')} cx="45%" cy="38%" r="58%">
              <stop offset="0%" stopColor="#F5B867" />
              <stop offset="65%" stopColor="#C87528" />
              <stop offset="100%" stopColor="#854312" />
            </radialGradient>
            <linearGradient id={g('icing')} x1="16" y1="16" x2="48" y2="38" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#F3E8D8" />
            </linearGradient>
          </defs>
          <ellipse cx="32" cy="52" rx="20" ry="4.5" fill="#000000" fillOpacity="0.24" />
          <path d="M13 31v11.5c0 5.5 8.5 9.5 19 9.5s19-4 19-9.5V31H13Z" fill="#A65A1A" />
          <ellipse cx="32" cy="31" rx="19" ry="12.5" fill={`url(#${g('roll')})`} stroke="#7C3F10" strokeWidth="1.3" />
          <path
            d="M32 31c0-1.6-1.8-2.6-3.4-2.2-2.8.6-4.2 3.2-3.2 5.6 1.4 3.4 5.8 4.8 9.6 3.6 5.2-1.6 7.8-6.4 6-11.2-2.2-5.6-9-8.2-15.4-6-6.2 2.2-9.2 7.5-7.6 13"
            stroke="#5C2808"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <path
            d="M17.5 29.5c2.2-5.5 8.2-9 14.8-9 6.8 0 12.2 3.2 14.2 8.2 1 2.4-.8 5.2-2.4 7.8-1 1.6-2.4 1.2-2.8-.6-.4-1.8-2.4-2.2-3.6-.2-1.4 2.4-3.4 3.2-4.6.4-1-2.2-3.4-2.4-4.8.2-1.4 2.6-3.8 2.2-4.6-.4-.8-2.4-3-2.6-4.2-.6-1.4 2.2-3-2.8-2-5.8Z"
            fill={`url(#${g('icing')})`}
            stroke="#DFCBB5"
            strokeWidth="0.8"
            opacity="0.95"
          />
          <path d="M24 23.5c3.5-1.5 8-1.8 12-.8" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );

    case 'donut':
      return (
        <svg viewBox="0 0 64 64" className={className} fill="none" aria-hidden="true">
          <defs>
            <radialGradient id={g('dough')} cx="45%" cy="40%" r="55%">
              <stop offset="0%" stopColor="#F5C37C" />
              <stop offset="100%" stopColor="#C17A30" />
            </radialGradient>
            <linearGradient id={g('glaze')} x1="16" y1="12" x2="48" y2="48" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FF94C2" />
              <stop offset="55%" stopColor="#EC4899" />
              <stop offset="100%" stopColor="#BE185D" />
            </linearGradient>
          </defs>
          <ellipse cx="32" cy="54" rx="18" ry="3.8" fill="#000000" fillOpacity="0.22" />
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M32 12a20 20 0 1 0 0 40 20 20 0 0 0 0-40Zm0 13.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Z"
            fill={`url(#${g('dough')})`}
          />
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M32 12.2c10.4 0 18.8 7.8 19.6 17.8.3 3.2-2.2 5.4-4.2 3.8-2-1.6-4.2.4-5.2 2.6-1 2.2-4 3.4-6.2 1.6-1.8-1.4-4.2-1.4-6 0-2.2 1.8-5.2.6-6.2-1.6-1-2.2-3.2-4.2-5.2-2.6-2 1.6-4.5-.6-4.2-3.8C13.2 20 21.6 12.2 32 12.2Zm0 13.3a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Z"
            fill={`url(#${g('glaze')})`}
          />
          <path d="M19.5 23.5a14.5 14.5 0 0 1 11-7.8" stroke="#FFE4F1" strokeWidth="2.6" strokeLinecap="round" opacity="0.85" />
          <rect x="23" y="18" width="4.4" height="1.8" rx="0.9" transform="rotate(-24 23 18)" fill="#FEF08A" />
          <rect x="36" y="17.5" width="4.4" height="1.8" rx="0.9" transform="rotate(28 36 17.5)" fill="#6EE7B7" />
          <rect x="43" y="25" width="4.4" height="1.8" rx="0.9" transform="rotate(64 43 25)" fill="#FFFFFF" />
          <rect x="17.5" y="29" width="4.4" height="1.8" rx="0.9" transform="rotate(-55 17.5 29)" fill="#7DD3FC" />
          <rect x="38.5" y="34.5" width="4.2" height="1.8" rx="0.9" transform="rotate(-18 38.5 34.5)" fill="#FEF08A" />
          <rect x="24" y="38.5" width="4.2" height="1.8" rx="0.9" transform="rotate(22 24 38.5)" fill="#FFFFFF" />
        </svg>
      );

    case 'muffin':
      return (
        <svg viewBox="0 0 64 64" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={g('mufTop')} x1="16" y1="12" x2="48" y2="36" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FCE0A6" />
              <stop offset="55%" stopColor="#DF9B52" />
              <stop offset="100%" stopColor="#A66024" />
            </linearGradient>
            <linearGradient id={g('liner')} x1="18" y1="34" x2="46" y2="54" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#E2E8F0" />
              <stop offset="100%" stopColor="#94A3B8" />
            </linearGradient>
          </defs>
          <ellipse cx="32" cy="54.5" rx="15" ry="3.4" fill="#000000" fillOpacity="0.22" />
          <path d="M17.5 34h29l-3.4 17.5a3 3 0 0 1-3 2.5H23.9a3 3 0 0 1-3-2.5L17.5 34Z" fill={`url(#${g('liner')})`} stroke="#94A3B8" strokeWidth="0.9" />
          <path d="M23.5 35l1.6 18M29 35l.8 18M35 35l-.8 18M40.5 35l-1.6 18" stroke="#64748B" strokeWidth="1.3" opacity="0.5" />
          <path
            d="M14 34c-1-3.5 1-7.5 4.2-9.5C20.2 16.5 25.8 12.5 32 12.5s11.8 4 13.8 12c3.2 2 5.2 6 4.2 9.5-.8 2.8-5.5 3.6-18 3.6s-17.2-.8-18-3.6Z"
            fill={`url(#${g('mufTop')})`}
            stroke="#8C4E1C"
            strokeWidth="1.2"
          />
          <path d="M22.5 20.5a11 11 0 0 1 11-5" stroke="#FFFBEB" strokeWidth="2.2" strokeLinecap="round" opacity="0.7" />
          <circle cx="24" cy="25" r="3.4" fill="#3730A3" />
          <circle cx="23" cy="24" r="1.1" fill="#A5B4FC" />
          <circle cx="35.5" cy="21" r="3.2" fill="#312E81" />
          <circle cx="34.6" cy="20.1" r="1" fill="#A5B4FC" />
          <circle cx="41.5" cy="29.5" r="3.1" fill="#3730A3" />
          <circle cx="40.6" cy="28.6" r="1" fill="#A5B4FC" />
          <circle cx="29.5" cy="31" r="2.8" fill="#4338CA" />
          <circle cx="28.7" cy="30.2" r="0.9" fill="#C7D2FE" />
        </svg>
      );

    case 'rose_bouquet':
      return (
        <svg viewBox="0 0 64 64" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={g('wrap')} x1="18" y1="30" x2="46" y2="56" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F5E6D3" />
              <stop offset="100%" stopColor="#C8A986" />
            </linearGradient>
          </defs>
          <ellipse cx="32" cy="56" rx="12" ry="2.8" fill="#000000" fillOpacity="0.22" />
          <path d="M21 31c-6-2-9-6.5-8-11 4.8.4 9 3.5 10.5 8.5L21 31Z" fill="#22C55E" />
          <path d="M43 31c6-2 9-6.5 8-11-4.8.4-9 3.5-10.5 8.5L43 31Z" fill="#16A34A" />
          <path d="M32 24c-2-5.5 0-10.5 3.5-13.5 2.4 4.2 2.2 9.5-.5 13.8L32 24Z" fill="#15803D" />
          <path d="M17 30h30l-12 24.5a3.3 3.3 0 0 1-6 0L17 30Z" fill={`url(#${g('wrap')})`} stroke="#A68766" strokeWidth="1.2" />
          <path d="M23 30l9 21 9-21" fill="#FFF7ED" opacity="0.55" />
          {[
            { cx: 24, cy: 25, r: 7.5, c1: '#F43F5E', c2: '#9F1239' },
            { cx: 40, cy: 25, r: 7.5, c1: '#FB7185', c2: '#BE123C' },
            { cx: 32, cy: 19, r: 8.5, c1: '#F43F5E', c2: '#881337' },
          ].map((rose, i) => (
            <g key={i}>
              <circle cx={rose.cx} cy={rose.cy} r={rose.r} fill={rose.c1} stroke={rose.c2} strokeWidth="1.2" />
              <path
                d={`M${rose.cx} ${rose.cy}c0-1.4 1.5-2.2 2.6-1.4 1.6 1.2 1 3.6-1 4.2-2.6.8-4.8-1.4-4.2-4.2.5-2.4 2.8-3.8 5.2-3.2`}
                stroke="#FFE4E6"
                strokeWidth="1.4"
                strokeLinecap="round"
                opacity="0.85"
              />
            </g>
          ))}
          <path d="M26 42.5h12" stroke="#E11D48" strokeWidth="3.5" strokeLinecap="round" />
          <path
            d="M32 42.5c-4-3.2-7.5-1.5-6.5 1.2.8 2 4.2 1.2 6.5-1.2Zm0 0c4-3.2 7.5-1.5 6.5 1.2-.8 2-4.2 1.2-6.5-1.2Z"
            fill="#F43F5E"
          />
        </svg>
      );

    case 'sunflower_bouquet':
      return (
        <svg viewBox="0 0 64 64" className={className} fill="none" aria-hidden="true">
          <ellipse cx="32" cy="56" rx="12" ry="2.8" fill="#000000" fillOpacity="0.22" />
          <path d="M19 32h26l-10 22.5a3.3 3.3 0 0 1-6 0L19 32Z" fill="#D4A373" stroke="#9C6B3B" strokeWidth="1.2" />
          {[
            { cx: 24, cy: 25, r: 9.5 },
            { cx: 40, cy: 26, r: 9 },
            { cx: 32, cy: 18, r: 10.5 },
          ].map((sf, idx) => (
            <g key={idx}>
              {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
                <ellipse
                  key={deg}
                  cx={sf.cx}
                  cy={sf.cy - sf.r * 0.68}
                  rx={sf.r * 0.28}
                  ry={sf.r * 0.52}
                  transform={`rotate(${deg} ${sf.cx} ${sf.cy})`}
                  fill="#FACC15"
                  stroke="#CA8A04"
                  strokeWidth="0.8"
                />
              ))}
              <circle cx={sf.cx} cy={sf.cy} r={sf.r * 0.44} fill="#5C3415" stroke="#3B1E08" strokeWidth="1" />
              <circle cx={sf.cx - 1.2} cy={sf.cy - 1.2} r={sf.r * 0.14} fill="#92400E" />
            </g>
          ))}
          <path d="M27 43h10" stroke="#FDE68A" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
      );

    case 'lavender_bouquet':
      return (
        <svg viewBox="0 0 64 64" className={className} fill="none" aria-hidden="true">
          <ellipse cx="32" cy="56" rx="12" ry="2.8" fill="#000000" fillOpacity="0.22" />
          <path d="M24 34 20 14M32 34V10M40 34l4-20" stroke="#4D7C5B" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M18 32c-4-3-5.5-7-4-10.5 3.5 1 6 4 6.5 8L18 32Z" fill="#6EE7B7" opacity="0.75" />
          <path d="M46 32c4-3 5.5-7 4-10.5-3.5 1-6 4-6.5 8L46 32Z" fill="#34D399" opacity="0.75" />
          {[
            [20, 14],
            [21.2, 18.5],
            [22.4, 23],
            [23.4, 27.5],
            [32, 10.5],
            [32, 15.5],
            [32, 20.5],
            [32, 25.5],
            [44, 14],
            [42.8, 18.5],
            [41.6, 23],
            [40.6, 27.5],
          ].map(([cx, cy], idx) => (
            <ellipse
              key={idx}
              cx={cx}
              cy={cy}
              rx="3.2"
              ry="2.2"
              fill={idx % 2 === 0 ? '#A78BFA' : '#C4B5FD'}
              stroke="#6D28D9"
              strokeWidth="0.9"
            />
          ))}
          <path d="M19 32h26l-10 22.5a3.3 3.3 0 0 1-6 0L19 32Z" fill="#EDE4D6" stroke="#B8A994" strokeWidth="1.2" />
          <path d="M27 43h10" stroke="#8B5CF6" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );

    case 'macaron':
      return (
        <svg viewBox="0 0 64 64" className={className} fill="none" aria-hidden="true">
          <ellipse cx="32" cy="54" rx="20" ry="3.8" fill="#000000" fillOpacity="0.22" />
          <rect x="13" y="38" width="38" height="12" rx="6" fill="#86EFAC" stroke="#16A34A" strokeWidth="1.2" />
          <rect x="15" y="42.5" width="34" height="3.2" rx="1.6" fill="#FEF9C3" />
          <rect x="16" y="25" width="34" height="12" rx="6" fill="#F9A8D4" stroke="#DB2777" strokeWidth="1.2" />
          <rect x="18" y="29.5" width="30" height="3.2" rx="1.6" fill="#FFF1F2" />
          <rect x="19" y="12.5" width="28" height="11.5" rx="5.75" fill="#FDE68A" stroke="#D97706" strokeWidth="1.2" />
          <rect x="21" y="17" width="24" height="2.8" rx="1.4" fill="#FFFBEB" />
          <path d="M24 15.5h8" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" opacity="0.8" />
        </svg>
      );

    case 'truffle':
      return (
        <svg viewBox="0 0 64 64" className={className} fill="none" aria-hidden="true">
          <ellipse cx="32" cy="54.5" rx="19" ry="3.6" fill="#000000" fillOpacity="0.24" />
          <rect x="12" y="16" width="40" height="36" rx="8" fill="#3B251A" stroke="#D4AF37" strokeWidth="2.2" />
          <rect x="16" y="20" width="32" height="28" rx="5" fill="#261710" />
          {[
            [24, 27.5],
            [40, 27.5],
            [24, 40.5],
            [40, 40.5],
          ].map(([cx, cy], idx) => (
            <g key={idx}>
              <circle cx={cx} cy={cy} r="5.5" fill="#4D7C0F" stroke="#84CC16" strokeWidth="1.1" />
              <circle cx={cx - 1.4} cy={cy - 1.4} r="1.7" fill="#BEF264" opacity="0.7" />
            </g>
          ))}
        </svg>
      );

    case 'tea_set':
      return (
        <svg viewBox="0 0 64 64" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={g('pot')} x1="16" y1="22" x2="48" y2="52" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FDE68A" />
              <stop offset="55%" stopColor="#D99B38" />
              <stop offset="100%" stopColor="#9A6518" />
            </linearGradient>
          </defs>
          <ellipse cx="32" cy="53.5" rx="19" ry="3.8" fill="#000000" fillOpacity="0.22" />
          <path d="M18 35 10 27.5" stroke="#D99B38" strokeWidth="4.2" strokeLinecap="round" />
          <path d="M46 31h4a5.5 5.5 0 0 1 0 11h-4" stroke="#B7791F" strokeWidth="3.6" strokeLinecap="round" />
          <ellipse cx="32" cy="37.5" rx="15.5" ry="13.5" fill={`url(#${g('pot')})`} stroke="#854D0E" strokeWidth="1.3" />
          <path d="M22.5 31.5a11 11 0 0 1 7-4" stroke="#FFFBEB" strokeWidth="2.4" strokeLinecap="round" opacity="0.75" />
          <ellipse cx="32" cy="24.5" rx="9" ry="3" fill="#FEF3C7" stroke="#9A6518" strokeWidth="1.2" />
          <circle cx="32" cy="20.5" r="2.8" fill="#D99B38" stroke="#854D0E" strokeWidth="1.1" />
          <circle cx="32" cy="39" r="3" fill="#FFFFFF" />
          <circle cx="32" cy="39" r="1.4" fill="#F59E0B" />
        </svg>
      );

    case 'cooked_dish':
      return (
        <svg viewBox="0 0 64 64" className={className} fill="none" aria-hidden="true">
          <ellipse cx="32" cy="49.5" rx="22" ry="5.5" fill="#000000" fillOpacity="0.22" />
          <ellipse cx="32" cy="46.5" rx="22" ry="6.2" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="0.9" />
          <ellipse cx="32" cy="45.5" rx="16.5" ry="4" fill="#E2E8F0" />
          <path d="M17 44c1.5-9.5 7.5-15 15-15s13.5 5.5 15 15H17Z" fill="#FB923C" stroke="#C2410C" strokeWidth="1.3" />
          <path d="M28 29c2-3.5 5.5-4.5 7.5-2.5-1.5 2.5-4.5 3.5-7.5 2.5Z" fill="#22C55E" />
          <path d="M25 22c0-2.8 2-3.5 2-6M32 20c0-3 2-3.8 2-6.5M39 22c0-2.6 2-3.4 2-5.8" stroke="#D97706" strokeWidth="1.8" strokeLinecap="round" opacity="0.72" />
        </svg>
      );

    default:
      return (
        <svg viewBox="0 0 64 64" className={className} fill="none" aria-hidden="true">
          <ellipse cx="32" cy="54" rx="17" ry="3.5" fill="#000000" fillOpacity="0.22" />
          <rect x="15" y="27" width="34" height="25" rx="5" fill="#F43F5E" stroke="#BE123C" strokeWidth="1.3" />
          <rect x="12.5" y="21" width="39" height="8" rx="3" fill="#FB7185" stroke="#BE123C" strokeWidth="1.2" />
          <rect x="29" y="21" width="6" height="31" fill="#FDE68A" />
          <path
            d="M32 21c-4.5-6.5-10.5-5-9.5-1 1 3.2 6.5 1.8 9.5 1Zm0 0c4.5-6.5 10.5-5 9.5-1-1 3.2-6.5 1.8-9.5 1Z"
            fill="#FDE68A"
            stroke="#D97706"
            strokeWidth="1.1"
          />
        </svg>
      );
  }
};
