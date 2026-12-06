import type { CoinGeckoFullTokenCheck } from './coingecko';
import { getVerifiedXStockMeta } from './solanaConfig';

export type TokenSafetyVerdict = 'Looks Healthy' | 'Check Carefully' | 'High Risk';
export type TokenSafetyTone = 'emerald' | 'amber' | 'rose';
export type TokenSafetySignalLevel = 'good' | 'caution' | 'danger' | 'neutral';
export type ScreenerDecision = 'BUY' | 'WATCH' | 'AVOID';

export interface TokenSafetyInput {
  reserveUsd?: number | null;
  volume24hUsd?: number | null;
  fdvUsd?: number | null;
  priceChange24h?: number | null;
  mintAuthority?: string | boolean | null;
  freezeAuthority?: string | boolean | null;
  isHoneypot?: boolean | null;
  top10HoldersPct?: number | null;
  poolAgeDays?: number | null;
  gtScore?: number | null;
  isTokenizedStock?: boolean;
}

export interface TokenSafetyBullet {
  id: string;
  category: 'liquidity' | 'activity' | 'controls' | 'holders' | 'age' | 'quality';
  label: string;
  detail: string;
  level: TokenSafetySignalLevel;
}

export interface TokenSafetyPills {
  liquidity: string;
  safety: string;
  holders: string;
  activity: string;
}

export interface TokenScreenerParts {
  safety: number;
  liquidity: number;
  momentum: number;
  holders: number;
}

export interface TokenCompactMetrics {
  liquidity: string;
  volume24h: string;
  top10: string;
  rules: string;
}

export interface TokenSafetyEvaluation {
  verdict: TokenSafetyVerdict;
  decision: ScreenerDecision;
  score: number;
  tone: TokenSafetyTone;
  isStock: boolean;
  headline: string;
  gateReason: string | null;
  summary: string;
  parts: TokenScreenerParts;
  compact: TokenCompactMetrics;
  pills: TokenSafetyPills;
  bullets: TokenSafetyBullet[];
  flags: string[];
}

type AuthorityStatus = 'active' | 'revoked' | 'unknown';

const REVOKED_AUTHORITY_VALUES = new Set([
  'no',
  'false',
  'none',
  'null',
  'revoked',
  'disabled',
  'renounced',
  'burned',
  'locked',
]);

function parseAuthorityStatus(raw: string | boolean | null | undefined): AuthorityStatus {
  if (raw === undefined) return 'unknown';
  if (raw === null || raw === false) return 'revoked';
  if (raw === true) return 'active';
  const clean = raw.trim().toLowerCase();
  if (!clean || REVOKED_AUTHORITY_VALUES.has(clean)) return 'revoked';
  return 'active';
}

function isFinitePositiveOrZero(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

export function formatCompactUsd(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return 'N/A';
  }
  if (value >= 1_000_000_000) {
    return `$${(value / 1_000_000_000).toFixed(2)}B`;
  }
  if (value >= 1_000_000) {
    return `$${(value / 1_000_000).toFixed(1)}M`;
  }
  if (value >= 1_000) {
    return `$${Math.round(value / 1_000)}K`;
  }
  if (value >= 1) {
    return `$${Math.round(value)}`;
  }
  return `$${value.toFixed(2)}`;
}

function formatAgeHuman(days: number): string {
  if (days >= 365) {
    const years = Math.floor(days / 365);
    return years === 1 ? 'over 1 year' : `over ${years} years`;
  }
  if (days >= 60) {
    const months = Math.floor(days / 30);
    return `${months} months`;
  }
  if (days >= 2) {
    return `${Math.round(days)} days`;
  }
  if (days >= 1) {
    return '1 day';
  }
  const hours = Math.max(1, Math.round(days * 24));
  return hours === 1 ? '1 hour' : `${hours} hours`;
}

/**
 * Deterministic plain-English safety evaluator for Solana tokens.
 * Translates raw on-chain liquidity, trading activity, creator controls,
 * holder spread, market age, and quality rating into consumer-friendly verdicts.
 */
export function evaluateTokenSafety(input: TokenSafetyInput): TokenSafetyEvaluation {
  const isStock = input.isTokenizedStock === true;
  let score = 65;
  let scoreCeiling = 100;
  let forceHighRisk = false;
  let blockHealthy = false;
  let observedSignals = 0;
  let gateReason: string | null = null;

  const bullets: TokenSafetyBullet[] = [];
  const flags: string[] = [];

  const reserveUsd = isFinitePositiveOrZero(input.reserveUsd) ? input.reserveUsd : null;
  const volume24hUsd = isFinitePositiveOrZero(input.volume24hUsd) ? input.volume24hUsd : null;
  const fdvUsd = isFinitePositiveOrZero(input.fdvUsd) ? input.fdvUsd : null;
  const priceChange24h =
    typeof input.priceChange24h === 'number' && Number.isFinite(input.priceChange24h)
      ? input.priceChange24h
      : null;
  const top10HoldersPct = isFinitePositiveOrZero(input.top10HoldersPct)
    ? Math.min(100, input.top10HoldersPct)
    : null;
  const poolAgeDays = isFinitePositiveOrZero(input.poolAgeDays) ? input.poolAgeDays : null;
  const gtScore = isFinitePositiveOrZero(input.gtScore) ? Math.min(100, input.gtScore) : null;

  const mintStatus = parseAuthorityStatus(input.mintAuthority);
  const freezeStatus = parseAuthorityStatus(input.freezeAuthority);
  const isSellingBlocked = input.isHoneypot === true;

  // 4-part Screener Sub-Scores (0-100)
  let partLiquidity = 50;
  let partMomentum = 50;
  let partSafety = 70;
  let partHolders = 65;

  // 1. Liquidity / Trading Depth (reserveUsd)
  let liquidityPill = 'Market depth unknown';
  if (reserveUsd !== null) {
    observedSignals += 1;
    const fmt = formatCompactUsd(reserveUsd);
    if (reserveUsd >= 500_000) {
      score += 15;
      partLiquidity = reserveUsd >= 5_000_000 ? 96 : 86;
      liquidityPill = `Easy to trade (${fmt})`;
      bullets.push({
        id: 'liquidity_deep',
        category: 'liquidity',
        label: 'Easy to buy and sell',
        detail: `Plenty of cash is available in this market (${fmt}), so everyday swaps go through smoothly.`,
        level: 'good',
      });
    } else if (reserveUsd >= 100_000) {
      score += 10;
      partLiquidity = 74;
      liquidityPill = `Good depth (${fmt})`;
      bullets.push({
        id: 'liquidity_good',
        category: 'liquidity',
        label: 'Solid market depth',
        detail: `${fmt} is available for trading, which comfortably supports normal everyday swaps.`,
        level: 'good',
      });
    } else if (reserveUsd >= 50_000) {
      score += 4;
      partLiquidity = 56;
      liquidityPill = `Moderate depth (${fmt})`;
      bullets.push({
        id: 'liquidity_moderate',
        category: 'liquidity',
        label: 'Moderate market depth',
        detail: `${fmt} is available for trading. Small swaps work fine, while larger ones may shift the price.`,
        level: 'caution',
      });
    } else if (reserveUsd >= 10_000) {
      score -= 10;
      partLiquidity = 34;
      blockHealthy = true;
      flags.push('thin_market');
      liquidityPill = `Thin market (${fmt})`;
      bullets.push({
        id: 'liquidity_thin',
        category: 'liquidity',
        label: 'Thin market',
        detail: `Only ${fmt} is available for trading, so buying or selling larger amounts could swing the price.`,
        level: 'caution',
      });
    } else {
      score -= 30;
      partLiquidity = 12;
      forceHighRisk = true;
      gateReason = gateReason ?? `Liquidity below $10K (${fmt})`;
      scoreCeiling = Math.min(scoreCeiling, 30);
      flags.push('very_low_cash_depth');
      liquidityPill = `Very low depth (${fmt})`;
      bullets.push({
        id: 'liquidity_very_low',
        category: 'liquidity',
        label: 'Very low market depth',
        detail: `Only ${fmt} is available right now — it may be hard to cash back out without a big price drop.`,
        level: 'danger',
      });
    }
  } else {
    bullets.push({
      id: 'liquidity_unknown',
      category: 'liquidity',
      label: 'Market depth not reported',
      detail: 'Available trading cash could not be verified for this token yet.',
      level: 'neutral',
    });
  }

  // 2. Trading Activity & Momentum (volume24hUsd + priceChange24h + fdvUsd)
  let activityPill = 'Activity unknown';
  if (volume24hUsd !== null) {
    observedSignals += 1;
    const fmtVol = formatCompactUsd(volume24hUsd);
    if (volume24hUsd >= 500_000) {
      score += 8;
      partMomentum = 84;
      activityPill = `Active 24h (${fmtVol})`;
      bullets.push({
        id: 'activity_high',
        category: 'activity',
        label: 'Active trading today',
        detail: `${fmtVol} changed hands over the last 24 hours.`,
        level: 'good',
      });
    } else if (volume24hUsd >= 100_000) {
      score += 6;
      partMomentum = 72;
      activityPill = `Active 24h (${fmtVol})`;
      bullets.push({
        id: 'activity_high',
        category: 'activity',
        label: 'Active trading today',
        detail: `${fmtVol} changed hands over the last 24 hours.`,
        level: 'good',
      });
    } else if (volume24hUsd >= 10_000) {
      score += 3;
      partMomentum = 54;
      activityPill = `Steady 24h (${fmtVol})`;
      bullets.push({
        id: 'activity_steady',
        category: 'activity',
        label: 'Steady trading today',
        detail: `${fmtVol} was traded over the last 24 hours.`,
        level: 'neutral',
      });
    } else {
      score -= 8;
      partMomentum = 26;
      flags.push('quiet_trading');
      activityPill = `Quiet 24h (${fmtVol})`;
      bullets.push({
        id: 'activity_quiet',
        category: 'activity',
        label: 'Very quiet trading',
        detail: `Only ${fmtVol} traded in the last 24 hours, so prices may be slow to update.`,
        level: 'caution',
      });
    }
  }

  if (priceChange24h !== null) {
    if (priceChange24h >= 3 && priceChange24h <= 35) {
      partMomentum = Math.min(100, partMomentum + 12);
    } else if (priceChange24h > 0) {
      partMomentum = Math.min(100, partMomentum + 5);
    } else if (priceChange24h <= -12) {
      partMomentum = Math.max(10, partMomentum - 18);
    } else if (priceChange24h < -3) {
      partMomentum = Math.max(15, partMomentum - 8);
    }
  }

  if (fdvUsd !== null && reserveUsd !== null && reserveUsd > 0) {
    const valueToDepthRatio = fdvUsd / reserveUsd;
    if (fdvUsd >= 10_000_000 && reserveUsd < 50_000 && valueToDepthRatio >= 250) {
      score -= 15;
      partLiquidity = Math.max(10, partLiquidity - 20);
      blockHealthy = true;
      flags.push('valuation_vs_depth_mismatch');
      bullets.push({
        id: 'valuation_mismatch',
        category: 'liquidity',
        label: 'High price tag vs. small market',
        detail: `Total market value (${formatCompactUsd(fdvUsd)}) is far larger than the cash available to trade (${formatCompactUsd(reserveUsd)}).`,
        level: 'danger',
      });
    }
  }

  // 3. Token Controls & Selling Safety (Stock-aware rules from Trading Screener)
  let safetyPill = 'Controls unverified';
  let compactRules = 'Unverified';
  if (isSellingBlocked) {
    observedSignals += 1;
    score -= 60;
    partSafety = 5;
    forceHighRisk = true;
    gateReason = 'Honeypot / sell block flagged';
    scoreCeiling = Math.min(scoreCeiling, 10);
    flags.push('selling_blocked');
    safetyPill = 'Selling may be blocked';
    compactRules = 'Blocked';
    bullets.push({
      id: 'controls_selling_blocked',
      category: 'controls',
      label: 'Selling warning',
      detail: 'Safety checks flagged that buyers may not be able to sell this token back after buying.',
      level: 'danger',
    });
  } else if (isStock) {
    // Regulated tokenized stocks (xStocks) use Token-2022 issuer controls by design
    observedSignals += 1;
    score += 8;
    partSafety = gtScore !== null ? Math.max(72, Math.round(gtScore)) : 82;
    safetyPill = 'Regulated issuer';
    compactRules = 'RWA Issuer';
    bullets.push({
      id: 'controls_rwa_issuer',
      category: 'controls',
      label: 'Regulated RWA stock controls',
      detail: 'Issuer mint/compliance controls are standard for backed stock tokens on Solana.',
      level: 'good',
    });
  } else if (mintStatus === 'active' && freezeStatus === 'active') {
    observedSignals += 1;
    score -= 32;
    partSafety = 25;
    blockHealthy = true;
    flags.push('creator_can_create_supply', 'transfers_can_be_paused');
    const isMajorEstablished =
      reserveUsd !== null && reserveUsd >= 1_000_000 && gtScore !== null && gtScore >= 80;
    if (!isMajorEstablished) {
      forceHighRisk = true;
      gateReason = gateReason ?? 'Active mint & freeze authority';
      scoreCeiling = Math.min(scoreCeiling, 40);
    } else {
      partSafety = 55;
      scoreCeiling = Math.min(scoreCeiling, 68);
    }
    safetyPill = 'Creator holds full controls';
    compactRules = 'Mutable';
    bullets.push({
      id: 'controls_both_active',
      category: 'controls',
      label: 'Creator can change supply & pause transfers',
      detail: 'The issuer can still create extra tokens or freeze wallet transfers at any time.',
      level: isMajorEstablished ? 'caution' : 'danger',
    });
  } else if (mintStatus === 'active') {
    observedSignals += 1;
    score -= 18;
    partSafety = 38;
    blockHealthy = true;
    scoreCeiling = Math.min(scoreCeiling, 68);
    flags.push('creator_can_create_supply');
    safetyPill = 'Supply not locked';
    compactRules = 'Mintable';
    bullets.push({
      id: 'controls_mint_active',
      category: 'controls',
      label: 'More tokens can be created',
      detail: 'The creator still has permission to issue extra supply, which could dilute existing holders.',
      level: 'caution',
    });
  } else if (freezeStatus === 'active') {
    observedSignals += 1;
    score -= 20;
    partSafety = 32;
    blockHealthy = true;
    scoreCeiling = Math.min(scoreCeiling, 65);
    flags.push('transfers_can_be_paused');
    safetyPill = 'Transfers can be paused';
    compactRules = 'Freezable';
    bullets.push({
      id: 'controls_freeze_active',
      category: 'controls',
      label: 'Transfers can be paused',
      detail: 'The creator still has permission to lock or pause token transfers for holders.',
      level: 'danger',
    });
  } else if (mintStatus === 'revoked' && freezeStatus === 'revoked') {
    observedSignals += 1;
    score += 10;
    partSafety = 90;
    safetyPill = 'Supply locked';
    compactRules = 'Locked';
    bullets.push({
      id: 'controls_locked',
      category: 'controls',
      label: 'Supply locked & transfers open',
      detail: 'No one can create surprise extra tokens or pause your ability to move them.',
      level: 'good',
    });
  } else if (input.isHoneypot === false) {
    observedSignals += 1;
    score += 3;
    partSafety = 74;
    safetyPill = 'No sell block detected';
    compactRules = 'Clean';
  }

  // 4. Holder Distribution (top10HoldersPct — Stock gate 95% vs Token gate 60%)
  let holdersPill = 'Holder spread unknown';
  if (top10HoldersPct !== null) {
    observedSignals += 1;
    const pctText = `${Math.round(top10HoldersPct)}%`;
    if (isStock) {
      if (top10HoldersPct <= 95) {
        partHolders = top10HoldersPct <= 60 ? 85 : 70;
        holdersPill = `Custodian / top 10: ${pctText}`;
        bullets.push({
          id: 'holders_stock_normal',
          category: 'holders',
          label: `Custodian & LP distribution (${pctText})`,
          detail: 'Tokenized stocks naturally cluster in issuer reserves and DEX liquidity pools.',
          level: 'good',
        });
      } else {
        score -= 22;
        partHolders = 25;
        forceHighRisk = true;
        gateReason = gateReason ?? `Top 10 hold ${pctText} (>95% stock limit)`;
        scoreCeiling = Math.min(scoreCeiling, 40);
        flags.push('high_holder_concentration');
        holdersPill = `Top 10 hold ${pctText}`;
        bullets.push({
          id: 'holders_stock_extreme',
          category: 'holders',
          label: 'Extreme holder concentration',
          detail: `Top 10 wallets hold ${pctText}, exceeding the 95% tokenized-stock threshold.`,
          level: 'danger',
        });
      }
    } else if (top10HoldersPct <= 25) {
      score += 8;
      partHolders = 92;
      holdersPill = `Broadly held (top 10: ${pctText})`;
      bullets.push({
        id: 'holders_broad',
        category: 'holders',
        label: 'Widely held',
        detail: `The top 10 wallets own ${pctText}, showing healthy ownership spread.`,
        level: 'good',
      });
    } else if (top10HoldersPct <= 50) {
      score -= 6;
      partHolders = 68;
      holdersPill = `Top 10 hold ${pctText}`;
      bullets.push({
        id: 'holders_moderate',
        category: 'holders',
        label: 'Moderately concentrated',
        detail: `The top 10 wallets own ${pctText} of the token — big sells could cause price bumps.`,
        level: 'caution',
      });
    } else if (top10HoldersPct < 70) {
      score -= 18;
      partHolders = 42;
      blockHealthy = true;
      flags.push('high_holder_concentration');
      holdersPill = `Top 10 hold ${pctText}`;
      bullets.push({
        id: 'holders_high',
        category: 'holders',
        label: 'Concentrated ownership',
        detail: `The top 10 wallets hold ${pctText} of supply. A few large sellers could move the price sharply.`,
        level: 'danger',
      });
    } else {
      score -= 30;
      partHolders = 18;
      forceHighRisk = true;
      gateReason = gateReason ?? `Top 10 hold ${pctText}`;
      scoreCeiling = Math.min(scoreCeiling, 35);
      flags.push('high_holder_concentration');
      holdersPill = `Top 10 hold ${pctText}`;
      bullets.push({
        id: 'holders_extreme',
        category: 'holders',
        label: 'Heavily concentrated ownership',
        detail: `Just 10 wallets own ${pctText} of this token, creating high risk of sudden price drops.`,
        level: 'danger',
      });
    }
  }

  // 5. Market Age (poolAgeDays)
  if (poolAgeDays !== null) {
    observedSignals += 1;
    const ageLabel = formatAgeHuman(poolAgeDays);
    if (poolAgeDays >= 90) {
      score += 5;
      bullets.push({
        id: 'age_established',
        category: 'age',
        label: 'Established market',
        detail: `Active for ${ageLabel}, giving a longer track record to judge.`,
        level: 'good',
      });
    } else if (poolAgeDays >= 14) {
      bullets.push({
        id: 'age_recent',
        category: 'age',
        label: 'Newer market',
        detail: `Trading for ${ageLabel} — still building a longer history.`,
        level: 'neutral',
      });
    } else if (poolAgeDays >= 2) {
      score -= 8;
      blockHealthy = true;
      flags.push('brand_new_market');
      bullets.push({
        id: 'age_very_new',
        category: 'age',
        label: 'Very new token market',
        detail: `Only ${ageLabel} old — brand-new markets can swing up or down quickly.`,
        level: 'caution',
      });
    } else {
      score -= 16;
      blockHealthy = true;
      flags.push('brand_new_market');
      bullets.push({
        id: 'age_brand_new',
        category: 'age',
        label: 'Just launched',
        detail: `Only ${ageLabel} old — extra caution recommended while early prices settle.`,
        level: 'danger',
      });
    }
  }

  // 6. Overall Quality Rating (gtScore 0-100)
  if (gtScore !== null) {
    observedSignals += 1;
    const roundedGt = Math.round(gtScore);
    partSafety = Math.round((partSafety + roundedGt) / 2);
    if (gtScore >= 75) {
      score += 6;
      bullets.push({
        id: 'quality_strong',
        category: 'quality',
        label: `Strong health score (${roundedGt}/100)`,
        detail: 'Independent market and token checks score strongly overall.',
        level: 'good',
      });
    } else if (gtScore >= 45) {
      score -= 3;
      bullets.push({
        id: 'quality_average',
        category: 'quality',
        label: `Average health score (${roundedGt}/100)`,
        detail: 'Some market signals look fine while others are still developing.',
        level: 'caution',
      });
    } else {
      score -= 18;
      blockHealthy = true;
      flags.push('low_quality_score');
      bullets.push({
        id: 'quality_low',
        category: 'quality',
        label: `Low health score (${roundedGt}/100)`,
        detail: 'Multiple independent token checks scored low — proceed carefully.',
        level: 'danger',
      });
    }
  }

  // If no meaningful metrics were provided at all, avoid falsely marking healthy
  if (observedSignals === 0) {
    blockHealthy = true;
    score = 50;
  }

  const boundedScore = Math.max(0, Math.min(scoreCeiling, Math.min(100, Math.round(score))));

  let verdict: TokenSafetyVerdict;
  let decision: ScreenerDecision;
  if (forceHighRisk || boundedScore < 45) {
    verdict = 'High Risk';
    decision = 'AVOID';
  } else if (blockHealthy || boundedScore < 72) {
    verdict = 'Check Carefully';
    decision = 'WATCH';
  } else {
    verdict = 'Looks Healthy';
    decision = 'BUY';
  }

  const tone: TokenSafetyTone =
    verdict === 'Looks Healthy' ? 'emerald' : verdict === 'Check Carefully' ? 'amber' : 'rose';

  // Trading Screener-style concise 1-line headline (zero paragraph clutter)
  const headlineParts: string[] = [];
  if (gateReason) {
    headlineParts.push(gateReason);
  } else {
    if (isStock) headlineParts.push('Stock');
    if (gtScore !== null) headlineParts.push(`GT ${Math.round(gtScore)}`);
    if (compactRules !== 'Unverified') headlineParts.push(compactRules);
    if (top10HoldersPct !== null) headlineParts.push(`Top 10: ${Math.round(top10HoldersPct)}%`);
  }
  const headline = headlineParts.join(' · ') || verdict;

  const summary =
    verdict === 'Looks Healthy'
      ? 'This token shows solid trading depth, active buyers, and clean safety checks for everyday use.'
      : verdict === 'Check Carefully'
        ? 'A few caution signs stood out — double-check the details below and start small if you decide to trade.'
        : 'Major warning signs were found. Avoid large swaps or skip this token unless you fully trust the issuer.';

  return {
    verdict,
    decision,
    score: boundedScore,
    tone,
    isStock,
    headline,
    gateReason,
    summary,
    parts: {
      safety: Math.max(0, Math.min(100, Math.round(partSafety))),
      liquidity: Math.max(0, Math.min(100, Math.round(partLiquidity))),
      momentum: Math.max(0, Math.min(100, Math.round(partMomentum))),
      holders: Math.max(0, Math.min(100, Math.round(partHolders))),
    },
    compact: {
      liquidity: reserveUsd !== null ? formatCompactUsd(reserveUsd) : '—',
      volume24h: volume24hUsd !== null ? formatCompactUsd(volume24hUsd) : '—',
      top10: top10HoldersPct !== null ? `${Math.round(top10HoldersPct)}%` : '—',
      rules: compactRules,
    },
    pills: {
      liquidity: liquidityPill,
      safety: safetyPill,
      holders: holdersPill,
      activity: activityPill,
    },
    bullets,
    flags,
  };
}

/**
 * Convenience helper to score a `CoinGeckoFullTokenCheck` directly.
 */
export function evaluateFullTokenCheckSafety(
  check: CoinGeckoFullTokenCheck,
): TokenSafetyEvaluation {
  const isStock = Boolean(getVerifiedXStockMeta(check.address));
  return evaluateTokenSafety({
    reserveUsd: check.reserveUsd,
    volume24hUsd: check.volume24hUsd,
    fdvUsd: check.fdvUsd,
    priceChange24h: check.priceChange24h,
    mintAuthority: check.security?.mintAuthority,
    freezeAuthority: check.security?.freezeAuthority,
    isHoneypot: check.security?.isHoneypot,
    top10HoldersPct: check.security?.top10HoldersPct,
    poolAgeDays: check.poolAgeDays,
    gtScore: check.security?.gtScore,
    isTokenizedStock: isStock,
  });
}
