import React, { useEffect, useState } from 'react';
import { getKnownSolanaTokenLogo, getVerifiedXStockMeta } from '../lib/solanaConfig';

export interface TokenLogoProps {
  symbol: string;
  mint?: string | null;
  imageUrl?: string | null;
  size?: number;
  /** Shows the Consumer Wallet Venn overlap (token logo + Solana emblem) for tokenized stocks/RWAs on Solana. */
  showSolanaVenn?: boolean;
  /** Surface color behind the Venn overlap ring so it cuts cleanly against its parent row. */
  ringColor?: string;
  className?: string;
}

const PROXIED_LOGO_HOSTS = new Set([
  'coin-images.coingecko.com',
  'assets.coingecko.com',
  'static.geckoterminal.com',
]);

function resolveProxiedLogoUrl(rawUrl: string | null | undefined): string | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' && PROXIED_LOGO_HOSTS.has(parsed.hostname)) {
      return `/api/coingecko?action=token_logo&url=${encodeURIComponent(trimmed)}`;
    }
  } catch {
    // Allow relative local URLs directly
  }
  return trimmed;
}

function hashHue(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i += 1) {
    h = (h * 31 + seed.charCodeAt(i)) % 360;
  }
  return Math.abs(h);
}

export const TokenLogo: React.FC<TokenLogoProps> = ({
  symbol,
  mint,
  imageUrl,
  size = 34,
  showSolanaVenn,
  ringColor = '#0a0e12',
  className = '',
}) => {
  const xStockMeta = getVerifiedXStockMeta(mint);
  const rawCandidate = imageUrl?.trim() || getKnownSolanaTokenLogo(mint) || null;
  const proxiedSrc = resolveProxiedLogoUrl(rawCandidate);

  // 0 = try proxiedSrc, 1 = fallback directly to rawCandidate (handles local Node TLS or proxy 502), 2 = initials
  const [fallbackStep, setFallbackStep] = useState<0 | 1 | 2>(0);
  const [imgLoaded, setImgLoaded] = useState(false);

  useEffect(() => {
    setFallbackStep(0);
    setImgLoaded(false);
  }, [proxiedSrc, rawCandidate]);

  const resolvedSrc =
    fallbackStep === 0
      ? proxiedSrc
      : fallbackStep === 1 && rawCandidate && rawCandidate !== proxiedSrc
        ? rawCandidate
        : null;
  const isVenn = showSolanaVenn ?? Boolean(xStockMeta);
  const hue = hashHue(mint || symbol || 'SOL');
  const initials = (symbol || '?').replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || '?';
  const fontSize = Math.max(9, Math.round(size * 0.36));

  const circleFace = (
    <span
      className="relative inline-block shrink-0 overflow-hidden border border-white/15"
      style={{
        width: size,
        height: size,
        borderRadius: '9999px',
        backgroundColor: imgLoaded ? '#0f172a' : `hsl(${hue} 42% 24%)`,
      }}
    >
      {!imgLoaded && (
        <span
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-center font-bold select-none"
          style={{
            color: `hsl(${hue} 78% 86%)`,
            fontSize,
            lineHeight: 1,
          }}
        >
          {initials}
        </span>
      )}
      {resolvedSrc && (
        <img
          src={resolvedSrc}
          alt={`${symbol} token logo`}
          width={size}
          height={size}
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={() => setImgLoaded(true)}
          onError={() => {
            setImgLoaded(false);
            setFallbackStep((prev) => {
              if (prev === 0 && rawCandidate && rawCandidate !== proxiedSrc) {
                return 1;
              }
              return 2;
            });
          }}
          className="absolute inset-0 w-full h-full object-cover transition-opacity duration-150"
          style={{
            width: size,
            height: size,
            borderRadius: '9999px',
            opacity: imgLoaded ? 1 : 0,
          }}
        />
      )}
    </span>
  );

  if (!isVenn) {
    return (
      <span className={`inline-flex items-center shrink-0 ${className}`}>
        {circleFace}
      </span>
    );
  }

  const solSize = Math.max(16, Math.round(size * 0.68));
  const vennWidth = Math.round(size + solSize * 0.62);
  const solLeft = Math.round(size * 0.72);
  const solTop = Math.round((size - solSize) / 2);
  const iconSize = Math.max(10, Math.round(solSize * 0.64));

  return (
    <span
      className={`relative inline-block shrink-0 ${className}`}
      style={{ width: vennWidth, height: size }}
      title={xStockMeta ? `${xStockMeta.name} on Solana` : `${symbol} on Solana`}
    >
      <span className="absolute left-0 top-0">{circleFace}</span>
      <span
        aria-hidden="true"
        className="absolute z-[2] flex items-center justify-center"
        style={{
          left: solLeft,
          top: solTop,
          width: solSize,
          height: solSize,
          borderRadius: '9999px',
          backgroundColor: '#0b0f14',
          boxShadow: `0 0 0 2px ${ringColor}`,
        }}
      >
        <svg
          viewBox="0 0 24 24"
          width={iconSize}
          height={iconSize}
          aria-hidden="true"
          style={{ display: 'block', width: iconSize, height: iconSize }}
        >
          <path fill="#14F195" d="M6.2 5.2h13.2l-2.1 2.7H4.1z" />
          <path fill="#45C8DC" d="M4.1 10.6h13.2l2.1 2.7H6.2z" />
          <path fill="#9945FF" d="M6.2 16h13.2l-2.1 2.7H4.1z" />
        </svg>
      </span>
    </span>
  );
};

export default TokenLogo;
