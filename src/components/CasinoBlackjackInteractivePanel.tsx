import React, { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../game/audio';
import {
  CASINO_CHIP_DENOMINATIONS,
  calculateBlackjackHandScore,
  createShuffledBlackjackShoe,
  evaluateBlackjackOutcome,
  shouldBlackjackDealerHit,
  type BlackjackCard,
  type BlackjackOutcomeKind,
  type BlackjackRoundSettlement,
  type CasinoChipDenomination,
} from '../game/cerriaGrandCasinoRules';
import type { CasinoWinBannerPayload } from './CasinoWinBanner';

export interface CasinoBlackjackInteractivePanelProps {
  isActive: boolean;
  cerbuckBalance: number;
  viewMode?: 'side' | 'focus';
  onViewModeChange?: (mode: 'side' | 'focus') => void;
  onClose: () => void;
  onRegisterCloseGuard?: (handler: (() => void) | null) => void;
  onDebitStake: (amountCerbuck: number) => { ok: boolean; message: string };
  onSettleTableGame: (payoutCerbuck: number, xpEarned: number, summaryMessage: string) => void;
  onShowWinBanner?: (payload: Omit<CasinoWinBannerPayload, 'id'>) => void;
  onClearWinBanner?: () => void;
}

type BlackjackPhase = 'betting' | 'player_turn' | 'dealer_turn' | 'settled';

interface ChipTheme {
  denom: CasinoChipDenomination;
  label: string;
  bodyHex: string;
  darkHex: string;
  stripeHex: string;
  ringHex: string;
}

const CHIP_THEMES: ReadonlyArray<ChipTheme> = [
  {
    denom: 1,
    label: '1',
    bodyHex: '#1d4ed8',
    darkHex: '#1e3a8a',
    stripeHex: '#f8fafc',
    ringHex: '#93c5fd',
  },
  {
    denom: 5,
    label: '5',
    bodyHex: '#dc2626',
    darkHex: '#7f1d1d',
    stripeHex: '#f8fafc',
    ringHex: '#fca5a5',
  },
  {
    denom: 25,
    label: '25',
    bodyHex: '#16a34a',
    darkHex: '#14532d',
    stripeHex: '#f8fafc',
    ringHex: '#86efac',
  },
  {
    denom: 100,
    label: '100',
    bodyHex: '#18181b',
    darkHex: '#09090b',
    stripeHex: '#f8fafc',
    ringHex: '#fbbf24',
  },
  {
    denom: 500,
    label: '500',
    bodyHex: '#7e22ce',
    darkHex: '#4c1d95',
    stripeHex: '#f8fafc',
    ringHex: '#e9d5ff',
  },
];

function getChipTheme(amount: number): ChipTheme {
  if (amount >= 500) return CHIP_THEMES[4];
  if (amount >= 100) return CHIP_THEMES[3];
  if (amount >= 25) return CHIP_THEMES[2];
  if (amount >= 5) return CHIP_THEMES[1];
  return CHIP_THEMES[0];
}

function decomposeIntoChips(total: number): ChipTheme[] {
  let rem = Math.max(0, Math.floor(total));
  const out: ChipTheme[] = [];
  const denoms: CasinoChipDenomination[] = [500, 100, 25, 5, 1];
  for (const d of denoms) {
    while (rem >= d && out.length < 7) {
      out.push(getChipTheme(d));
      rem -= d;
    }
  }
  return out;
}

const SUIT_SYMBOL: Record<BlackjackCard['suit'], string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
};

/** Realistic top-down 3D casino chip SVG matching the reference tablet interface */
const TopDownCasinoChipSvg: React.FC<{
  theme: ChipTheme;
  size?: number;
  selected?: boolean;
  showLabel?: boolean;
}> = ({ theme, size = 50, selected = false, showLabel = true }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    className="overflow-visible select-none"
    style={{
      filter: selected
        ? 'drop-shadow(0 0 10px rgba(56,189,248,0.95)) drop-shadow(0 4px 6px rgba(0,0,0,0.85))'
        : 'drop-shadow(0 4px 6px rgba(0,0,0,0.8))',
    }}
  >
    <defs>
      <radialGradient id={`bj-chip-grad-${theme.denom}`} cx="36%" cy="30%" r="70%">
        <stop offset="0%" stopColor={theme.bodyHex} />
        <stop offset="100%" stopColor={theme.darkHex} />
      </radialGradient>
    </defs>
    {/* Outer chip body */}
    <circle
      cx="32"
      cy="32"
      r="29"
      fill={`url(#bj-chip-grad-${theme.denom})`}
      stroke="#090d16"
      strokeWidth="1.5"
    />
    {/* 6 double white edge stripes */}
    {[0, 60, 120, 180, 240, 300].map((deg) => (
      <g key={deg} transform={`rotate(${deg} 32 32)`}>
        <rect x="27.5" y="3" width="9" height="7" rx="1.5" fill={theme.stripeHex} />
        <rect x="30.5" y="3" width="3" height="7" fill={theme.bodyHex} />
      </g>
    ))}
    {/* Inner dashed ring */}
    <circle
      cx="32"
      cy="32"
      r="21.5"
      fill={`url(#bj-chip-grad-${theme.denom})`}
      stroke={theme.ringHex}
      strokeWidth="1.5"
      strokeDasharray="4 3"
    />
    {/* Center white medallion */}
    <circle
      cx="32"
      cy="32"
      r="15.5"
      fill="#f8fafc"
      stroke={theme.bodyHex}
      strokeWidth="2"
    />
    <circle
      cx="32"
      cy="32"
      r="13"
      fill="none"
      stroke={theme.darkHex}
      strokeWidth="0.9"
      strokeDasharray="2.5 2"
    />
    {showLabel && (
      <text
        x="32"
        y="36.5"
        textAnchor="middle"
        fill="#0f172a"
        fontSize={theme.denom >= 100 ? '12.5' : '14.5'}
        fontWeight="900"
        fontFamily="system-ui, -apple-system, sans-serif"
      >
        {theme.label}
      </text>
    )}
  </svg>
);

/** Crisp 3D table playing card with blue Cerria 'C' back when hidden */
const TablePlayingCardView: React.FC<{
  card: BlackjackCard;
  hidden?: boolean;
  index?: number;
  compact?: boolean;
}> = ({ card, hidden = false, index = 0, compact = false }) => {
  const isRed = card.suit === 'hearts' || card.suit === 'diamonds';
  const suitChar = SUIT_SYMBOL[card.suit];
  const wClass = compact ? 'w-[54px] h-[76px]' : 'w-[66px] h-[94px] sm:w-[72px] sm:h-[102px]';

  if (hidden) {
    return (
      <div
        className={`${wClass} rounded-[7px] p-[3px] bg-white border border-slate-300 shadow-[0_8px_16px_rgba(0,0,0,0.65)] transition-transform duration-200`}
        style={{
          marginLeft: index > 0 ? (compact ? -16 : -18) : 0,
          transform: `rotate(${(index - 0.5) * 3}deg)`,
        }}
      >
        <div
          className="w-full h-full rounded-[5px] flex items-center justify-center relative overflow-hidden"
          style={{
            background: 'linear-gradient(145deg, #2563eb 0%, #1d4ed8 55%, #1e3a8a 100%)',
            border: '1.5px solid #93c5fd',
          }}
        >
          <div
            className="w-8 h-8 rounded-full border-2 border-white/80 flex items-center justify-center font-black text-white text-base shadow-inner"
            style={{ background: 'rgba(255,255,255,0.15)' }}
          >
            C
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`${wClass} rounded-[7px] bg-white border border-slate-300 shadow-[0_8px_16px_rgba(0,0,0,0.65)] flex flex-col justify-between p-1.5 select-none relative transition-transform duration-200`}
      style={{
        marginLeft: index > 0 ? (compact ? -16 : -18) : 0,
        transform: `rotate(${(index - 0.5) * 3.5}deg)`,
      }}
    >
      <div className="flex flex-col items-start leading-none">
        <span
          className={`text-[13px] sm:text-[15px] font-black tracking-tighter ${
            isRed ? 'text-[#dc2626]' : 'text-[#0f172a]'
          }`}
        >
          {card.rank}
        </span>
        <span className={`text-[11px] sm:text-[13px] ${isRed ? 'text-[#dc2626]' : 'text-[#0f172a]'}`}>
          {suitChar}
        </span>
      </div>

      <div
        className={`self-center text-[24px] sm:text-[28px] leading-none ${
          isRed ? 'text-[#dc2626]' : 'text-[#0f172a]'
        }`}
      >
        {suitChar}
      </div>

      <div className="flex flex-col items-end leading-none rotate-180">
        <span
          className={`text-[11px] sm:text-[13px] font-black tracking-tighter ${
            isRed ? 'text-[#dc2626]' : 'text-[#0f172a]'
          }`}
        >
          {card.rank}
        </span>
      </div>
    </div>
  );
};

export const CasinoBlackjackInteractivePanel: React.FC<CasinoBlackjackInteractivePanelProps> = ({
  isActive,
  cerbuckBalance,
  onClose,
  onRegisterCloseGuard,
  onDebitStake,
  onSettleTableGame,
  onShowWinBanner,
  onClearWinBanner,
}) => {
  const shoeRef = useRef<BlackjackCard[]>(createShuffledBlackjackShoe(6));
  const [selectedChip, setSelectedChip] = useState<CasinoChipDenomination>(25);

  // 3 betting circles on the green felt arc matching the reference Blackjack table:
  // Left circle: Side Bonus / Tie Bet (10:1), Center circle: Main Hand Bet, Right circle: Royal Pair / Bonus Spot
  const [leftSpotBet, setLeftSpotBet] = useState<number>(0);
  const [centerSpotBet, setCenterSpotBet] = useState<number>(25);
  const [rightSpotBet, setRightSpotBet] = useState<number>(0);

  const [lastBets, setLastBets] = useState<{ left: number; center: number; right: number }>({
    left: 0,
    center: 25,
    right: 0,
  });

  const [phase, setPhase] = useState<BlackjackPhase>('betting');
  const [isDoubled, setIsDoubled] = useState<boolean>(false);
  const [hasModifiedStagedBets, setHasModifiedStagedBets] = useState<boolean>(false);
  const [showExitConfirm, setShowExitConfirm] = useState<boolean>(false);
  const [playerHand, setPlayerHand] = useState<BlackjackCard[]>([]);
  const [dealerHand, setDealerHand] = useState<BlackjackCard[]>([]);
  const [holeRevealed, setHoleRevealed] = useState<boolean>(false);
  const [settlement, setSettlement] = useState<BlackjackRoundSettlement | null>(null);
  const [showSettledCenterNote, setShowSettledCenterNote] = useState<boolean>(false);
  const [lastWinCerbuck, setLastWinCerbuck] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<string>(
    'CLICK ANY BETTING CIRCLE TO PLACE CHIPS, THEN PRESS DEAL',
  );
  const [showPaytableModal, setShowPaytableModal] = useState<boolean>(false);
  const [soundMuted, setSoundMuted] = useState<boolean>(false);
  const [clockText, setClockText] = useState<string>('22:32');

  const dealerTimerRef = useRef<number | null>(null);
  const settledNoteTimerRef = useRef<number | null>(null);
  const pendingDealerFinishRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      setClockText(`${hh}:${mm}`);
    };
    updateClock();
    const id = window.setInterval(updateClock, 15000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    return () => {
      if (dealerTimerRef.current !== null) {
        window.clearTimeout(dealerTimerRef.current);
        dealerTimerRef.current = null;
      }
      if (settledNoteTimerRef.current !== null) {
        window.clearTimeout(settledNoteTimerRef.current);
        settledNoteTimerRef.current = null;
      }
      if (pendingDealerFinishRef.current) {
        pendingDealerFinishRef.current();
        pendingDealerFinishRef.current = null;
      }
    };
  }, []);

  const drawCard = (): BlackjackCard => {
    if (shoeRef.current.length < 18) {
      shoeRef.current = createShuffledBlackjackShoe(6);
    }
    const next = shoeRef.current.pop();
    return next ?? createShuffledBlackjackShoe(1)[0];
  };

  const totalStagedBet = leftSpotBet + centerSpotBet + rightSpotBet;
  const activeTotalBet = isDoubled ? totalStagedBet * 2 : totalStagedBet;

  const playerScore = calculateBlackjackHandScore(playerHand);
  const dealerFullScore = calculateBlackjackHandScore(dealerHand);
  const dealerVisibleScore =
    holeRevealed || dealerHand.length <= 1
      ? dealerFullScore
      : calculateBlackjackHandScore([dealerHand[0]]);

  const clearSettledNoteTimer = () => {
    if (settledNoteTimerRef.current !== null) {
      window.clearTimeout(settledNoteTimerRef.current);
      settledNoteTimerRef.current = null;
    }
  };

  const attemptCloseRef = useRef<() => void>(() => {});
  attemptCloseRef.current = () => {
    if (showExitConfirm) {
      if (!soundMuted) soundEngine.playUiClick();
      setShowExitConfirm(false);
      return;
    }
    const isRoundLive = phase === 'player_turn' || phase === 'dealer_turn';
    const hasStaged = phase === 'betting' && hasModifiedStagedBets && totalStagedBet > 0;
    if (isRoundLive || hasStaged) {
      if (!soundMuted) soundEngine.playUiClick();
      setShowExitConfirm(true);
      return;
    }
    if (!soundMuted) soundEngine.playUiCancel();
    onClose();
  };

  useEffect(() => {
    if (!onRegisterCloseGuard) return;
    const guard = () => attemptCloseRef.current();
    onRegisterCloseGuard(guard);
    return () => onRegisterCloseGuard(null);
  }, [onRegisterCloseGuard]);

  const handleConfirmExitTable = () => {
    if (dealerTimerRef.current !== null) {
      window.clearTimeout(dealerTimerRef.current);
      dealerTimerRef.current = null;
    }
    if (pendingDealerFinishRef.current) {
      pendingDealerFinishRef.current();
      pendingDealerFinishRef.current = null;
    }
    setShowExitConfirm(false);
    if (!soundMuted) soundEngine.playUiCancel();
    onClose();
  };

  const addChipToSpot = (spot: 'left' | 'center' | 'right', denom: number = selectedChip) => {
    if (phase === 'player_turn' || phase === 'dealer_turn') return;
    onClearWinBanner?.();
    clearSettledNoteTimer();
    setShowSettledCenterNote(false);
    setHasModifiedStagedBets(true);
    if (phase === 'settled') {
      setPlayerHand([]);
      setDealerHand([]);
      setHoleRevealed(false);
      setSettlement(null);
      setIsDoubled(false);
      setPhase('betting');
      setStatusMessage('CLICK ANY BETTING CIRCLE TO PLACE CHIPS, THEN PRESS DEAL');
    }
    if (!soundMuted) soundEngine.playCasinoChipClink();
    if (spot === 'left') {
      setLeftSpotBet((prev) => Math.min(1000, prev + denom));
    } else if (spot === 'center') {
      setCenterSpotBet((prev) => Math.min(1000, prev + denom));
    } else {
      setRightSpotBet((prev) => Math.min(1000, prev + denom));
    }
  };

  const handleClearBets = () => {
    if (phase === 'player_turn' || phase === 'dealer_turn') return;
    onClearWinBanner?.();
    clearSettledNoteTimer();
    setShowSettledCenterNote(false);
    setHasModifiedStagedBets(false);
    if (!soundMuted) soundEngine.playUiCancel();
    setLeftSpotBet(0);
    setCenterSpotBet(0);
    setRightSpotBet(0);
    setPlayerHand([]);
    setDealerHand([]);
    setHoleRevealed(false);
    setSettlement(null);
    setIsDoubled(false);
    setPhase('betting');
    setStatusMessage('BETS CLEARED · SELECT A CHIP AND CLICK A BETTING CIRCLE');
  };

  const handleRebet = () => {
    if (phase === 'player_turn' || phase === 'dealer_turn') return;
    onClearWinBanner?.();
    clearSettledNoteTimer();
    setShowSettledCenterNote(false);
    setHasModifiedStagedBets(true);
    if (!soundMuted) soundEngine.playCasinoChipClink();
    const restoreCenter = lastBets.center > 0 ? lastBets.center : 25;
    setLeftSpotBet(lastBets.left);
    setCenterSpotBet(restoreCenter);
    setRightSpotBet(lastBets.right);
    setPlayerHand([]);
    setDealerHand([]);
    setHoleRevealed(false);
    setSettlement(null);
    setIsDoubled(false);
    setPhase('betting');
    setStatusMessage('PREVIOUS BET RESTORED · PRESS DEAL TO START');
  };

  const finalizeRound = (
    finalPlayerCards: BlackjackCard[],
    finalDealerCards: BlackjackCard[],
    stakeUsed: number,
  ) => {
    pendingDealerFinishRef.current = null;
    setHasModifiedStagedBets(false);
    setShowExitConfirm(false);
    const res = evaluateBlackjackOutcome(finalPlayerCards, finalDealerCards, stakeUsed);
    const pFinal = calculateBlackjackHandScore(finalPlayerCards);
    const dFinal = calculateBlackjackHandScore(finalDealerCards);
    setSettlement(res);
    setHoleRevealed(true);
    setPhase('settled');
    setLastWinCerbuck(res.payoutCerbuck);

    if (!soundMuted) {
      if (res.outcome === 'player_blackjack') {
        soundEngine.playCasinoJackpotFanfare(true);
      } else if (res.outcome === 'player_win' || res.outcome === 'dealer_bust') {
        soundEngine.playCasinoJackpotFanfare(false);
      } else if (res.outcome === 'push') {
        soundEngine.playCasinoChipClink();
      } else {
        soundEngine.playHit();
      }
    }

    const isWinningRound =
      res.outcome === 'player_blackjack' ||
      res.outcome === 'player_win' ||
      res.outcome === 'dealer_bust';

    clearSettledNoteTimer();
    if (isWinningRound && res.payoutCerbuck > 0) {
      setShowSettledCenterNote(false);
      onShowWinBanner?.({
        tier: res.outcome === 'player_blackjack' ? 'blackjack' : 'standard',
        title:
          res.outcome === 'player_blackjack'
            ? 'BLACKJACK!'
            : res.outcome === 'dealer_bust'
              ? 'DEALER BUST!'
              : 'YOU WIN!',
        subtitle:
          res.outcome === 'player_blackjack'
            ? '3 to 2 Salon Privé Payout'
            : `Hand ${pFinal.total} vs ${dFinal.total}`,
        payoutCerbuck: res.payoutCerbuck,
      });
    } else {
      // Brief non-bouncing center status for Push / House Win that clears cleanly after ~2.75s
      setShowSettledCenterNote(true);
      settledNoteTimerRef.current = window.setTimeout(() => {
        setShowSettledCenterNote(false);
        settledNoteTimerRef.current = null;
      }, 2750);
    }

    setStatusMessage(res.headline);
    onSettleTableGame(res.payoutCerbuck, res.xpEarned, `BLACKJACK: ${res.headline}`);
  };

  const runDealerTurnSequence = (
    currentPlayerCards: BlackjackCard[],
    initialDealerCards: BlackjackCard[],
    stakeUsed: number,
  ) => {
    setPhase('dealer_turn');
    setHoleRevealed(true);

    // Pre-register a synchronous settlement fallback in case player settles & exits mid-dealer draw
    const settleImmediately = (cardsRef: BlackjackCard[]) => {
      const completed = [...cardsRef];
      while (shouldBlackjackDealerHit(completed)) {
        completed.push(drawCard());
      }
      const res = evaluateBlackjackOutcome(currentPlayerCards, completed, stakeUsed);
      onSettleTableGame(res.payoutCerbuck, res.xpEarned, `BLACKJACK: ${res.headline}`);
    };
    pendingDealerFinishRef.current = () => settleImmediately(initialDealerCards);

    const stepDealer = (cardsSoFar: BlackjackCard[]) => {
      pendingDealerFinishRef.current = () => settleImmediately(cardsSoFar);
      if (shouldBlackjackDealerHit(cardsSoFar)) {
        dealerTimerRef.current = window.setTimeout(() => {
          if (!soundMuted) soundEngine.playCardDealFlip();
          const nextCards = [...cardsSoFar, drawCard()];
          setDealerHand(nextCards);
          stepDealer(nextCards);
        }, 420);
      } else {
        dealerTimerRef.current = window.setTimeout(() => {
          finalizeRound(currentPlayerCards, cardsSoFar, stakeUsed);
        }, 320);
      }
    };

    stepDealer(initialDealerCards);
  };

  const handleDeal = () => {
    if (!isActive || phase === 'player_turn' || phase === 'dealer_turn') return;
    onClearWinBanner?.();
    clearSettledNoteTimer();
    setShowSettledCenterNote(false);
    setHasModifiedStagedBets(false);
    setShowExitConfirm(false);

    // Ensure at least the center circle has a bet if the user clicks DEAL immediately
    let effCenter = centerSpotBet;
    if (leftSpotBet + effCenter + rightSpotBet <= 0) {
      effCenter = selectedChip;
      setCenterSpotBet(effCenter);
    }
    const roundStake = leftSpotBet + effCenter + rightSpotBet;

    const debit = onDebitStake(roundStake);
    if (!debit.ok) {
      if (!soundMuted) soundEngine.playHit();
      setStatusMessage(debit.message.toUpperCase());
      return;
    }

    setLastBets({ left: leftSpotBet, center: effCenter, right: rightSpotBet });
    setLastWinCerbuck(0);
    if (!soundMuted) soundEngine.playCardDealFlip();

    const p1 = drawCard();
    const d1 = drawCard();
    const p2 = drawCard();
    const d2 = drawCard();

    const nextPlayer = [p1, p2];
    const nextDealer = [d1, d2];

    setPlayerHand(nextPlayer);
    setDealerHand(nextDealer);
    setIsDoubled(false);
    setSettlement(null);

    const pEval = calculateBlackjackHandScore(nextPlayer);
    const dEval = calculateBlackjackHandScore(nextDealer);

    if (pEval.isBlackjack || dEval.isBlackjack) {
      setHoleRevealed(true);
      finalizeRound(nextPlayer, nextDealer, roundStake);
      return;
    }

    setHoleRevealed(false);
    setPhase('player_turn');
    setStatusMessage(`YOUR HAND: ${pEval.total} · CHOOSE DOUBLE, HIT, OR STAND`);
  };

  const handleHit = () => {
    if (phase !== 'player_turn') return;
    if (!soundMuted) soundEngine.playCardDealFlip();

    const nextCard = drawCard();
    const nextPlayer = [...playerHand, nextCard];
    setPlayerHand(nextPlayer);

    const nextEval = calculateBlackjackHandScore(nextPlayer);
    if (nextEval.isBust) {
      finalizeRound(nextPlayer, dealerHand, activeTotalBet);
      return;
    }
    if (nextEval.total === 21) {
      runDealerTurnSequence(nextPlayer, dealerHand, activeTotalBet);
      return;
    }
    setStatusMessage(`DEALT ${nextCard.rank} · TOTAL ${nextEval.total}`);
  };

  const handleStand = () => {
    if (phase !== 'player_turn') return;
    if (!soundMuted) soundEngine.playUiClick();
    runDealerTurnSequence(playerHand, dealerHand, activeTotalBet);
  };

  const handleDoubleDown = () => {
    if (phase !== 'player_turn' || playerHand.length !== 2 || isDoubled) return;
    const extraStake = totalStagedBet;
    const debit = onDebitStake(extraStake);
    if (!debit.ok) {
      if (!soundMuted) soundEngine.playHit();
      setStatusMessage(debit.message.toUpperCase());
      return;
    }

    if (!soundMuted) {
      soundEngine.playCasinoChipClink();
      soundEngine.playCardDealFlip();
    }
    setIsDoubled(true);

    const finalStake = totalStagedBet * 2;
    const oneCard = drawCard();
    const nextPlayer = [...playerHand, oneCard];
    setPlayerHand(nextPlayer);

    const nextEval = calculateBlackjackHandScore(nextPlayer);
    if (nextEval.isBust) {
      finalizeRound(nextPlayer, dealerHand, finalStake);
      return;
    }
    runDealerTurnSequence(nextPlayer, dealerHand, finalStake);
  };

  const outcomeBannerColor = (outcome?: BlackjackOutcomeKind) => {
    if (!outcome) return '#38bdf8';
    if (outcome === 'player_blackjack' || outcome === 'player_win' || outcome === 'dealer_bust') {
      return '#22c55e';
    }
    if (outcome === 'push') return '#facc15';
    return '#ef4444';
  };

  const leftChips = decomposeIntoChips(leftSpotBet);
  const centerChips = decomposeIntoChips(isDoubled ? centerSpotBet * 2 : centerSpotBet);
  const rightChips = decomposeIntoChips(rightSpotBet);

  return (
    <div className="relative w-full rounded-[24px] overflow-hidden shadow-[0_28px_70px_rgba(0,0,0,0.92)] border-[3px] border-[#2b3548] bg-[#0a0f18] select-none">
      {/* =====================================================================
          3D PERSPECTIVE GREEN BAIZE BLACKJACK TABLE TOP (MATCHING 3D ASSET & REF)
         ===================================================================== */}
      <div
        className="relative w-full h-[540px] sm:h-[610px] overflow-hidden"
        style={{
          background:
            'radial-gradient(ellipse 86% 74% at 50% 24%, #289e48 0%, #177832 48%, #0d4d1f 82%, #072910 100%)',
        }}
      >
        {/* Subtle baize cloth texture grain & table spotlight vignette */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            backgroundImage:
              'radial-gradient(circle at 50% 18%, rgba(255,255,255,0.14) 0%, transparent 54%), radial-gradient(circle at 50% 50%, transparent 60%, rgba(0,0,0,0.55) 100%)',
          }}
        />

        {/* ===================================================================
            CURVED FELT RIBBONS, ARCHED RULES TEXT & 3 BETTING CIRCLE RINGS (SVG)
           =================================================================== */}
        <svg
          viewBox="0 0 1200 600"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none"
        >
          <defs>
            {/* Arched paths for authentic curved casino felt typography */}
            <path id="bj-arch-rule-1" d="M 285,104 Q 600,220 915,104" />
            <path id="bj-arch-rule-2" d="M 250,124 Q 600,252 950,124" />
            <path id="bj-arch-insurance" d="M 205,154 Q 600,302 995,154" />
          </defs>

          {/* Curved ribbon banner for INSURANCE PAYS 2 TO 1 */}
          <path
            d="M 190,136 Q 600,278 1010,136 L 1028,170 Q 600,318 172,170 Z"
            fill="rgba(11, 68, 26, 0.55)"
            stroke="rgba(167, 243, 208, 0.38)"
            strokeWidth="2"
          />
          {/* Ribbon swallowtail ends */}
          <path
            d="M 190,136 L 154,144 L 170,156 L 148,168 L 172,170 Z"
            fill="rgba(11, 68, 26, 0.65)"
            stroke="rgba(167, 243, 208, 0.35)"
            strokeWidth="1.5"
          />
          <path
            d="M 1010,136 L 1046,144 L 1030,156 L 1052,168 L 1028,170 Z"
            fill="rgba(11, 68, 26, 0.65)"
            stroke="rgba(167, 243, 208, 0.35)"
            strokeWidth="1.5"
          />

          {/* Engraved script logo in upper center (cleanly separated from top chip rack & PROGRESSIVE) */}
          <text
            x="600"
            y="76"
            textAnchor="middle"
            fill="#bbf7d0"
            opacity="0.82"
            fontSize="10"
            fontWeight="800"
            letterSpacing="3"
          >
            PROGRESSIVE
          </text>
          <text
            x="600"
            y="114"
            textAnchor="middle"
            fill="rgba(10, 56, 22, 0.72)"
            stroke="rgba(187, 247, 208, 0.25)"
            strokeWidth="1"
            fontSize="44"
            fontStyle="italic"
            fontWeight="800"
            fontFamily="Georgia, 'Playfair Display', serif"
          >
            Blackjack
          </text>

          <text
            fill="rgba(13, 66, 26, 0.9)"
            fontSize="16.5"
            fontWeight="900"
            letterSpacing="2.2"
            fontFamily="Georgia, serif"
          >
            <textPath href="#bj-arch-rule-1" startOffset="50%" textAnchor="middle">
              BLACKJACK PAYS 3 TO 2
            </textPath>
          </text>

          <text
            fill="#d1fae5"
            opacity="0.85"
            fontSize="12"
            fontWeight="700"
            letterSpacing="1.6"
            fontFamily="system-ui, sans-serif"
          >
            <textPath href="#bj-arch-rule-2" startOffset="50%" textAnchor="middle">
              DEALER MUST DRAW TO 16 AND STAND ON 17
            </textPath>
          </text>

          <text
            fill="#f8fafc"
            opacity="0.92"
            fontSize="21"
            fontWeight="800"
            letterSpacing="3.8"
            fontFamily="Georgia, serif"
          >
            <textPath href="#bj-arch-insurance" startOffset="50%" textAnchor="middle">
              INSURANCE PAYS 2 TO 1
            </textPath>
          </text>

          {/* Outer table felt contour line above mahogany rail */}
          <path
            d="M -20,395 Q 600,565 1220,395"
            fill="none"
            stroke="rgba(255,255,255,0.22)"
            strokeWidth="2"
          />
        </svg>

        {/* ===================================================================
            TOP DEALER EDGE HARDWARE:
            1) Clear Acrylic Discard Tray (Top-Left)
            2) Angled Table Limits / Payouts Plaque
            3) 6-Column Chrome Dealer Chip Rack (Top-Center)
            4) Angled Jackpot / Salon Vault Plaque
            5) 3D Angled 6-Deck Dealing Shoe (Top-Right)
           =================================================================== */}

        {/* 1. Top-Left 3D Clear Acrylic Discard Holder */}
        <div
          className="absolute top-3 left-5 sm:left-9 w-[92px] h-[112px] pointer-events-none"
          style={{
            transform: 'perspective(400px) rotateX(18deg) rotateZ(-8deg)',
          }}
        >
          {/* Acrylic walls */}
          <div
            className="w-full h-full rounded-[6px] border-2 border-white/35 relative overflow-hidden"
            style={{
              background:
                'linear-gradient(135deg, rgba(226,232,240,0.32) 0%, rgba(148,163,184,0.16) 60%, rgba(15,23,42,0.45) 100%)',
              boxShadow:
                '0 12px 24px rgba(0,0,0,0.55), inset 0 2px 6px rgba(255,255,255,0.45)',
            }}
          >
            {/* Metallic base plate inside discard box */}
            <div
              className="absolute inset-x-1.5 bottom-1.5 top-5 rounded-[4px]"
              style={{
                background: 'linear-gradient(180deg, #cbd5e1 0%, #94a3b8 60%, #64748b 100%)',
              }}
            />
            {/* Finger thumb-cutout on right edge */}
            <div className="absolute right-[-7px] top-1/2 -translate-y-1/2 w-4 h-6 rounded-full bg-[#177832] border-l-2 border-white/40" />
          </div>
        </div>

        {/* 2. Upper-Left Angled Table Limits & Payouts Plaque (Clickable) */}
        <button
          type="button"
          onClick={() => {
            if (!soundMuted) soundEngine.playUiClick();
            setShowPaytableModal((prev) => !prev);
          }}
          className="absolute top-4 left-[122px] sm:left-[160px] px-3.5 py-1.5 rounded-[6px] text-left cursor-pointer transition-transform hover:scale-105"
          style={{
            transform: 'rotate(-10deg)',
            background: 'linear-gradient(180deg, #1b4328 0%, #0d2816 80%, #07170c 100%)',
            border: '1.5px solid #cbd5e1',
            boxShadow: '0 6px 14px rgba(0,0,0,0.65), inset 0 1px 1px rgba(255,255,255,0.35)',
          }}
          title="View Table Limits & Payout Rules"
        >
          <div className="flex items-center justify-between gap-3 text-[11px] font-black text-white tracking-wider">
            <span>1 CB</span>
            <span className="text-emerald-300">MIN</span>
          </div>
          <div className="flex items-center justify-between gap-3 text-[11px] font-black text-white tracking-wider">
            <span>1000 CB</span>
            <span className="text-emerald-300">MAX</span>
          </div>
          <div className="mt-0.5 pt-0.5 border-t border-white/25 text-center text-[10px] font-black tracking-widest text-amber-300">
            PAYOUTS
          </div>
        </button>

        {/* 3. Top-Center 6-Column Chrome Dealer Chip Rack */}
        <div
          className="absolute top-0 left-1/2 -translate-x-1/2 px-2.5 pb-1.5 pt-1 rounded-b-[10px] flex items-center gap-1"
          style={{
            background: 'linear-gradient(180deg, #475569 0%, #1e293b 50%, #0f172a 100%)',
            border: '2px solid #94a3b8',
            borderTop: 'none',
            boxShadow: '0 10px 22px rgba(0,0,0,0.72), inset 0 -2px 4px rgba(255,255,255,0.25)',
          }}
        >
          {[
            CHIP_THEMES[4],
            CHIP_THEMES[3],
            CHIP_THEMES[2],
            CHIP_THEMES[2],
            CHIP_THEMES[1],
            CHIP_THEMES[1],
            CHIP_THEMES[0],
            CHIP_THEMES[0],
          ].map((chip, idx) => (
            <div
              key={idx}
              className="flex flex-col items-center bg-black/60 px-0.5 py-0.5 rounded-[5px] border border-white/15"
            >
              {/* Stacked tube slices above the top chip face */}
              <div className="w-7 h-1.5 rounded-full mb-[-2px]" style={{ background: chip.bodyHex }} />
              <div className="w-7 h-1.5 rounded-full mb-[-2px]" style={{ background: chip.stripeHex }} />
              <TopDownCasinoChipSvg theme={chip} size={28} />
            </div>
          ))}
        </div>

        {/* 4. Upper-Right Angled Jackpot / Salon Vault Plaque */}
        <div
          className="absolute top-4 right-[156px] sm:right-[198px] px-4 py-1.5 rounded-[6px] text-center pointer-events-none"
          style={{
            transform: 'rotate(9deg)',
            background: 'linear-gradient(180deg, #1b4328 0%, #0d2816 80%, #07170c 100%)',
            border: '1.5px solid #cbd5e1',
            boxShadow: '0 6px 14px rgba(0,0,0,0.65), inset 0 1px 1px rgba(255,255,255,0.35)',
          }}
        >
          <div className="text-[11px] font-black tracking-widest text-white">JACKPOT</div>
          <div className="text-[12px] font-black tabular-nums text-amber-300">
            {(20000.32 + activeTotalBet * 0.25).toFixed(2)} CB
          </div>
        </div>

        {/* 5. Top-Right 3D Angled 6-Deck Dealing Shoe */}
        <div
          className="absolute top-2 right-12 sm:right-14 w-[92px] h-[120px] pointer-events-none"
          style={{
            transform: 'perspective(420px) rotateX(14deg) rotateZ(18deg)',
          }}
        >
          <div
            className="w-full h-full rounded-[8px] p-2 flex flex-col justify-between relative"
            style={{
              background: 'linear-gradient(180deg, #64748b 0%, #cbd5e1 48%, #94a3b8 100%)',
              border: '2px solid #f8fafc',
              boxShadow: '0 14px 26px rgba(0,0,0,0.7)',
            }}
          >
            {/* Dark roller weight slot at top of shoe */}
            <div className="mx-auto w-7 h-9 rounded-[3px] bg-slate-900 border border-slate-500 flex items-end justify-center pb-1">
              <div className="w-5 h-3 bg-slate-200 rounded-[1px]" />
            </div>
            {/* Next card face-down in shoe chute with Cerria 'C' back */}
            <div
              className="w-full h-14 rounded-[5px] border-2 border-white flex items-center justify-center shadow-inner"
              style={{
                background: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
              }}
            >
              <span className="text-white font-black text-2xl drop-shadow">C</span>
            </div>
          </div>
        </div>

        {/* Dedicated Top-Right Close Button (Separated from bottom Rebet/utility icons) */}
        <button
          type="button"
          data-grand-casino-close-btn="true"
          onClick={() => attemptCloseRef.current()}
          aria-label="Leave Blackjack Table"
          title="Leave Blackjack Table (Esc)"
          className="absolute top-3 right-3 z-30 w-8 h-8 rounded-lg bg-black/65 hover:bg-rose-700/85 border border-[#e5c56b]/45 hover:border-rose-300/70 text-[#ecd280] hover:text-white flex items-center justify-center text-xs font-black transition cursor-pointer shadow"
        >
          ✕
        </button>

        {/* ===================================================================
            DEALER HAND ZONE (UPPER CENTER OF FELT)
           =================================================================== */}
        {dealerHand.length > 0 && (
          <div className="absolute top-[60px] left-1/2 -translate-x-1/2 z-20 flex flex-col items-center">
            <div className="flex items-center justify-center">
              {dealerHand.map((card, idx) => (
                <TablePlayingCardView
                  key={card.id}
                  card={card}
                  hidden={idx === 1 && !holeRevealed}
                  index={idx}
                  compact
                />
              ))}
            </div>
            <div
              className="mt-1 px-3 py-0.5 rounded-full text-[11px] font-black tracking-wider text-white shadow-lg border border-white/30"
              style={{
                background: dealerFullScore.isBust && holeRevealed
                  ? 'linear-gradient(180deg, #ef4444 0%, #991b1b 100%)'
                  : 'linear-gradient(180deg, #0f172a 0%, #020617 100%)',
              }}
            >
              DEALER: {holeRevealed ? dealerFullScore.total : `${dealerVisibleScore.total} + ?`}
              {holeRevealed && dealerFullScore.isBust ? ' (BUST)' : ''}
            </div>
          </div>
        )}

        {/* ===================================================================
            ROUND OUTCOME / STATUS PROMPT
            - Winning rounds celebrate via the top luxury CasinoWinBanner so the
              table felt stays completely unobstructed; non-win round notes
              auto-clear cleanly after ~2.75s with zero lingering bounce.
           =================================================================== */}
        {(phase !== 'settled' || (settlement && showSettledCenterNote)) && (
          <div
            className={`absolute left-1/2 -translate-x-1/2 z-20 pointer-events-none flex flex-col items-center ${
              playerHand.length > 0 ? 'top-[178px] sm:top-[184px]' : 'top-[256px] sm:top-[276px]'
            }`}
          >
            {settlement && showSettledCenterNote ? (
              <div
                className="px-4 py-1 rounded-full border shadow-[0_8px_22px_rgba(0,0,0,0.75)] text-center transition-opacity duration-200"
                style={{
                  background: 'linear-gradient(180deg, rgba(10,18,30,0.92) 0%, rgba(2,6,23,0.95) 100%)',
                  borderColor: outcomeBannerColor(settlement.outcome),
                }}
              >
                <div
                  className="text-xs font-black tracking-widest uppercase whitespace-nowrap"
                  style={{ color: outcomeBannerColor(settlement.outcome) }}
                >
                  {settlement.headline}
                </div>
              </div>
            ) : (
              <div className="px-4 py-1 rounded-full bg-black/50 border border-white/15 text-[11px] font-bold tracking-wider text-emerald-100/95 shadow whitespace-nowrap">
                {statusMessage}
              </div>
            )}
          </div>
        )}

        {/* ===================================================================
            3 CURVED PLAYER BETTING CIRCLES ON LOWER BAIZE ARC
            - Raised cleanly above the DEAL / CLEAR BETS center rail buttons
           =================================================================== */}

        {/* LEFT BETTING CIRCLE */}
        <div className="absolute left-[11%] sm:left-[15%] bottom-[174px] sm:bottom-[184px] -translate-x-1/2 z-10 flex flex-col items-center">
          <button
            type="button"
            onClick={() => addChipToSpot('left')}
            disabled={phase === 'player_turn' || phase === 'dealer_turn'}
            className="group relative w-[104px] h-[104px] sm:w-[114px] sm:h-[114px] rounded-full border-[2.5px] border-white/70 bg-emerald-950/20 hover:bg-emerald-900/35 hover:border-white transition-all flex flex-col items-center justify-center cursor-pointer shadow-[inset_0_0_18px_rgba(0,0,0,0.35)]"
            title="Place Chip on Left Spot"
          >
            <div className="absolute inset-[5px] rounded-full border border-white/35 pointer-events-none" />
            {leftChips.length > 0 ? (
              <div className="relative flex flex-col items-center">
                <div className="relative w-12 h-12">
                  {leftChips.map((c, i) => (
                    <div
                      key={i}
                      className="absolute left-0 top-0"
                      style={{ transform: `translateY(${-i * 3.5}px)` }}
                    >
                      <TopDownCasinoChipSvg theme={c} size={46} showLabel={i === leftChips.length - 1} />
                    </div>
                  ))}
                </div>
                <span className="mt-1 px-2 py-0.5 rounded bg-black/75 text-[11px] font-black text-white tabular-nums border border-white/20">
                  {leftSpotBet} CB
                </span>
              </div>
            ) : (
              <span className="text-[10px] font-black tracking-widest text-white/55 group-hover:text-white/90">
                SIDE BET
              </span>
            )}
            {/* Sub-circle with Spade crest at bottom-left of circle */}
            <div className="absolute -bottom-5 left-2 w-10 h-10 rounded-full border-2 border-white/70 bg-[#14632b] flex items-center justify-center shadow-md">
              <span className="text-white text-xl leading-none">♠</span>
            </div>
          </button>
        </div>

        {/* CENTER MAIN BETTING CIRCLE + PLAYER DEALT CARDS */}
        <div className="absolute left-1/2 bottom-[142px] sm:bottom-[150px] -translate-x-1/2 z-20 flex flex-col items-center">
          {/* Dealt Player Cards Fan right above the center circle */}
          {playerHand.length > 0 && (
            <div className="mb-2 flex flex-col items-center">
              <div className="flex items-center justify-center">
                {playerHand.map((card, idx) => (
                  <TablePlayingCardView key={card.id} card={card} index={idx} compact />
                ))}
              </div>
              <div
                className="mt-1 px-3.5 py-0.5 rounded-full text-[11px] font-black tracking-wider text-white shadow-lg border border-white/35"
                style={{
                  background: playerScore.isBust
                    ? 'linear-gradient(180deg, #ef4444 0%, #991b1b 100%)'
                    : playerScore.isBlackjack
                      ? 'linear-gradient(180deg, #16a34a 0%, #14532d 100%)'
                      : 'linear-gradient(180deg, #0284c7 0%, #0369a1 100%)',
                }}
              >
                PLAYER: {playerScore.total}
                {playerScore.isBlackjack ? ' · BLACKJACK!' : playerScore.isBust ? ' · BUST' : ''}
                {isDoubled ? ' (2X)' : ''}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => addChipToSpot('center')}
            disabled={phase === 'player_turn' || phase === 'dealer_turn'}
            className="group relative w-[112px] h-[112px] sm:w-[120px] sm:h-[120px] rounded-full border-[2.5px] border-white/80 bg-emerald-950/25 hover:bg-emerald-900/40 hover:border-cyan-300 transition-all flex flex-col items-center justify-center cursor-pointer shadow-[inset_0_0_20px_rgba(0,0,0,0.4)]"
            title="Click to Add Chip to Main Hand Bet"
          >
            <div className="absolute inset-[5px] rounded-full border border-white/40 pointer-events-none" />
            {centerChips.length > 0 ? (
              <div className="relative flex flex-col items-center">
                <div className="relative w-12 h-12">
                  {centerChips.map((c, i) => (
                    <div
                      key={i}
                      className="absolute left-0 top-0"
                      style={{ transform: `translateY(${-i * 3.5}px)` }}
                    >
                      <TopDownCasinoChipSvg theme={c} size={48} showLabel={i === centerChips.length - 1} />
                    </div>
                  ))}
                </div>
                <span className="mt-1 px-2.5 py-0.5 rounded bg-black/80 text-[11px] font-black text-emerald-300 tabular-nums border border-emerald-400/40 shadow">
                  {isDoubled ? centerSpotBet * 2 : centerSpotBet} CB
                </span>
              </div>
            ) : (
              <span className="text-[11px] font-black tracking-widest text-white/75 group-hover:text-white">
                MAIN BET
              </span>
            )}
            {/* Sub-circle with Spade crest at bottom-center */}
            <div className="absolute -bottom-5 left-1/2 -translate-x-1/2 w-10 h-10 rounded-full border-2 border-white/75 bg-[#14632b] flex items-center justify-center shadow-md">
              <span className="text-white text-xl leading-none">♠</span>
            </div>
          </button>
        </div>

        {/* RIGHT BETTING CIRCLE */}
        <div className="absolute right-[11%] sm:right-[15%] bottom-[174px] sm:bottom-[184px] translate-x-1/2 z-10 flex flex-col items-center">
          <button
            type="button"
            onClick={() => addChipToSpot('right')}
            disabled={phase === 'player_turn' || phase === 'dealer_turn'}
            className="group relative w-[104px] h-[104px] sm:w-[114px] sm:h-[114px] rounded-full border-[2.5px] border-white/70 bg-emerald-950/20 hover:bg-emerald-900/35 hover:border-white transition-all flex flex-col items-center justify-center cursor-pointer shadow-[inset_0_0_18px_rgba(0,0,0,0.35)]"
            title="Place Chip on Right Spot"
          >
            <div className="absolute inset-[5px] rounded-full border border-white/35 pointer-events-none" />
            {rightChips.length > 0 ? (
              <div className="relative flex flex-col items-center">
                <div className="relative w-12 h-12">
                  {rightChips.map((c, i) => (
                    <div
                      key={i}
                      className="absolute left-0 top-0"
                      style={{ transform: `translateY(${-i * 3.5}px)` }}
                    >
                      <TopDownCasinoChipSvg theme={c} size={46} showLabel={i === rightChips.length - 1} />
                    </div>
                  ))}
                </div>
                <span className="mt-1 px-2 py-0.5 rounded bg-black/75 text-[11px] font-black text-white tabular-nums border border-white/20">
                  {rightSpotBet} CB
                </span>
              </div>
            ) : (
              <span className="text-[10px] font-black tracking-widest text-white/55 group-hover:text-white/90">
                BONUS BET
              </span>
            )}
            {/* Sub-circle with Spade crest at bottom-right of circle */}
            <div className="absolute -bottom-5 right-2 w-10 h-10 rounded-full border-2 border-white/70 bg-[#14632b] flex items-center justify-center shadow-md">
              <span className="text-white text-xl leading-none">♠</span>
            </div>
          </button>
        </div>

        {/* ===================================================================
            CLEAN CURVED 3D MAHOGANY BOLSTER RAIL (NO SILVER TRAYS OR CUP HOLDERS)
           =================================================================== */}
        <svg
          viewBox="0 0 1200 185"
          preserveAspectRatio="none"
          className="absolute bottom-0 inset-x-0 w-full h-[145px] sm:h-[160px] pointer-events-none z-10"
        >
          <defs>
            <linearGradient id="bj-mahogany-wood" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#7c361b" />
              <stop offset="28%" stopColor="#57220e" />
              <stop offset="72%" stopColor="#381407" />
              <stop offset="100%" stopColor="#1b0903" />
            </linearGradient>
            <linearGradient id="bj-chrome-rim" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#94a3b8" />
              <stop offset="25%" stopColor="#f8fafc" />
              <stop offset="50%" stopColor="#64748b" />
              <stop offset="75%" stopColor="#f8fafc" />
              <stop offset="100%" stopColor="#94a3b8" />
            </linearGradient>
          </defs>

          {/* Outer dark leather & shadow base below the rail */}
          <path
            d="M -20,10 Q 600,165 1220,10 L 1220,190 L -20,190 Z"
            fill="#0b0e14"
          />

          {/* Curved Mahogany Wood Bolster Body */}
          <path
            d="M -20,0 Q 600,152 1220,0 L 1220,108 Q 600,235 -20,108 Z"
            fill="url(#bj-mahogany-wood)"
            stroke="url(#bj-chrome-rim)"
            strokeWidth="4.5"
          />
          {/* Subtle wood specular highlight arc */}
          <path
            d="M 0,18 Q 600,166 1200,18"
            fill="none"
            stroke="rgba(255,215,180,0.22)"
            strokeWidth="6"
          />
        </svg>

        {/* Bottom-left live clock indicator matching reference UI (e.g. 🕒 22:32) */}
        <div className="absolute bottom-3 left-4 z-20 flex items-center gap-1.5 text-white/85 text-xs font-bold tracking-wider pointer-events-none">
          <span className="inline-flex items-center justify-center w-4 h-4 rounded-full border border-white/60 text-[10px]">
            🕒
          </span>
          <span className="tabular-nums">{clockText}</span>
        </div>

        {/* ===================================================================
            LARGE CIRCULAR GLOSSY ACTION BUTTONS MOUNTED ON CENTER RAIL
            - Betting/Settled: [DEAL] (Green) + [CLEAR BETS] (Cyan) + [REBET]
            - Player Turn: [DOUBLE] (Cyan) + [HIT] (Green) + [STAND] (Red)
           =================================================================== */}
        <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 px-5 py-1.5 rounded-full bg-black/70 border border-white/20 shadow-[0_10px_25px_rgba(0,0,0,0.9)]">
          {phase === 'player_turn' ? (
            <>
              {/* DOUBLE BUTTON */}
              <button
                type="button"
                onClick={handleDoubleDown}
                disabled={playerHand.length !== 2 || isDoubled}
                className="group relative flex flex-col items-center cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-transform active:scale-95"
              >
                <div
                  className="w-[64px] h-[64px] sm:w-[70px] sm:h-[70px] rounded-full border-[3px] border-white flex items-center justify-center shadow-[0_6px_16px_rgba(0,0,0,0.85)] group-hover:brightness-110"
                  style={{
                    background:
                      'radial-gradient(circle at 35% 28%, #67e8f9 0%, #0284c7 62%, #0c4a6e 100%)',
                  }}
                >
                  <span className="text-white font-black text-lg drop-shadow">2X</span>
                </div>
                <span className="-mt-2 px-2.5 py-0.5 rounded bg-[#090d14] border border-white/30 text-[10px] font-black tracking-wider text-white shadow">
                  DOUBLE
                </span>
              </button>

              {/* HIT BUTTON */}
              <button
                type="button"
                data-casino-bj-hit-btn="true"
                onClick={handleHit}
                className="group relative flex flex-col items-center cursor-pointer transition-transform active:scale-95"
              >
                <div
                  className="w-[68px] h-[68px] sm:w-[74px] sm:h-[74px] rounded-full border-[3px] border-white flex items-center justify-center shadow-[0_6px_18px_rgba(0,0,0,0.85)] group-hover:brightness-110"
                  style={{
                    background:
                      'radial-gradient(circle at 35% 28%, #a3e635 0%, #16a34a 62%, #14532d 100%)',
                  }}
                >
                  <svg className="w-8 h-8 text-white drop-shadow" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M6 3h9a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm13 4h1a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-1V7zm-8.5 3v2.5H8v2h2.5V17h2v-2.5H15v-2h-2.5V10h-2z" />
                  </svg>
                </div>
                <span className="-mt-2 px-3 py-0.5 rounded bg-[#090d14] border border-white/30 text-[10px] font-black tracking-wider text-white shadow">
                  HIT
                </span>
              </button>

              {/* STAND BUTTON */}
              <button
                type="button"
                data-casino-bj-stand-btn="true"
                onClick={handleStand}
                className="group relative flex flex-col items-center cursor-pointer transition-transform active:scale-95"
              >
                <div
                  className="w-[64px] h-[64px] sm:w-[70px] sm:h-[70px] rounded-full border-[3px] border-white flex items-center justify-center shadow-[0_6px_16px_rgba(0,0,0,0.85)] group-hover:brightness-110"
                  style={{
                    background:
                      'radial-gradient(circle at 35% 28%, #fca5a5 0%, #dc2626 60%, #7f1d1d 100%)',
                  }}
                >
                  <svg className="w-8 h-8 text-white drop-shadow" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M18 11V7a1.5 1.5 0 0 0-3 0v3h-.5V5.5a1.5 1.5 0 0 0-3 0V10H11V4.5a1.5 1.5 0 0 0-3 0V10h-.5V6.5a1.5 1.5 0 0 0-3 0V15a6 6 0 0 0 6 6h2a6 6 0 0 0 6-6v-3.5a1.5 1.5 0 0 0-3 0V11z" />
                  </svg>
                </div>
                <span className="-mt-2 px-2.5 py-0.5 rounded bg-[#090d14] border border-white/30 text-[10px] font-black tracking-wider text-white shadow">
                  STAND
                </span>
              </button>
            </>
          ) : (
            <>
              {/* DEAL BUTTON */}
              <button
                type="button"
                data-casino-bj-deal-btn="true"
                onClick={handleDeal}
                disabled={phase === 'dealer_turn'}
                className="group relative flex flex-col items-center cursor-pointer disabled:opacity-45 transition-transform active:scale-95"
              >
                <div
                  className="w-[68px] h-[68px] sm:w-[76px] sm:h-[76px] rounded-full border-[3px] border-white flex items-center justify-center shadow-[0_6px_18px_rgba(0,0,0,0.85)] group-hover:brightness-110"
                  style={{
                    background:
                      'radial-gradient(circle at 35% 28%, #a3e635 0%, #22c55e 58%, #15803d 100%)',
                  }}
                >
                  {/* Two fanned playing cards icon */}
                  <svg className="w-9 h-9 text-white drop-shadow" viewBox="0 0 32 32" fill="currentColor">
                    <rect
                      x="6"
                      y="6"
                      width="12"
                      height="18"
                      rx="2"
                      transform="rotate(-12 12 15)"
                      fill="#ffffff"
                      stroke="#15803d"
                      strokeWidth="1.2"
                    />
                    <rect
                      x="13"
                      y="6"
                      width="12"
                      height="18"
                      rx="2"
                      transform="rotate(10 19 15)"
                      fill="#ffffff"
                      stroke="#15803d"
                      strokeWidth="1.2"
                    />
                  </svg>
                </div>
                <span className="-mt-2 px-3.5 py-0.5 rounded bg-[#090d14] border border-white/35 text-[11px] font-black tracking-wider text-white shadow">
                  DEAL
                </span>
              </button>

              {/* CLEAR BETS BUTTON */}
              <button
                type="button"
                onClick={totalStagedBet > 0 ? handleClearBets : handleRebet}
                disabled={phase === 'dealer_turn'}
                className="group relative flex flex-col items-center cursor-pointer disabled:opacity-45 transition-transform active:scale-95"
              >
                <div
                  className="w-[68px] h-[68px] sm:w-[76px] sm:h-[76px] rounded-full border-[3px] border-white flex items-center justify-center shadow-[0_6px_18px_rgba(0,0,0,0.85)] group-hover:brightness-110"
                  style={{
                    background:
                      'radial-gradient(circle at 35% 28%, #67e8f9 0%, #0284c7 60%, #0c4a6e 100%)',
                  }}
                >
                  <svg className="w-9 h-9 text-white drop-shadow" viewBox="0 0 32 32" fill="none">
                    <circle cx="16" cy="16" r="10" stroke="white" strokeWidth="2.5" strokeDasharray="4 2" />
                    <path d="M12 12l8 8M20 12l-8 8" stroke="white" strokeWidth="3" strokeLinecap="round" />
                  </svg>
                </div>
                <span className="-mt-2 px-2.5 py-0.5 rounded bg-[#090d14] border border-white/35 text-[11px] font-black tracking-wider text-white shadow">
                  {totalStagedBet > 0 ? 'CLEAR BETS' : 'REBET'}
                </span>
              </button>
            </>
          )}
        </div>

        {/* ===================================================================
            PAYTABLE & RULES POPOVER MODAL (WHEN 'PAYOUTS' OR '?' IS CLICKED)
           =================================================================== */}
        {showPaytableModal && (
          <div
            className="absolute inset-0 z-40 bg-black/75 flex items-center justify-center p-4"
            onClick={() => setShowPaytableModal(false)}
          >
            <div
              className="w-full max-w-md rounded-2xl bg-[#0f172a] border-2 border-emerald-400/60 p-5 text-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-white/15 pb-2.5 mb-3">
                <h3 className="text-sm font-black tracking-widest uppercase text-emerald-300">
                  PROGRESSIVE BLACKJACK PAYOUTS & RULES
                </h3>
                <button
                  type="button"
                  onClick={() => setShowPaytableModal(false)}
                  className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-xs font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>
              <ul className="space-y-2 text-xs text-slate-200">
                <li className="flex justify-between">
                  <span>Natural Blackjack (Ace + 10-Value):</span>
                  <span className="font-black text-amber-300">3 TO 2 (2.5x Return)</span>
                </li>
                <li className="flex justify-between">
                  <span>Standard Winning Hand / Dealer Bust:</span>
                  <span className="font-black text-emerald-300">1 TO 1 (2.0x Return)</span>
                </li>
                <li className="flex justify-between">
                  <span>Push (Tie Score):</span>
                  <span className="font-black text-sky-300">1.0x Stake Returned</span>
                </li>
                <li className="flex justify-between">
                  <span>Dealer Rules:</span>
                  <span className="font-bold text-white">Draws to 16, Stands on all 17</span>
                </li>
                <li className="flex justify-between">
                  <span>Table Limits:</span>
                  <span className="font-bold text-white">1 CB Min · 1,000 CB Max</span>
                </li>
              </ul>
            </div>
          </div>
        )}

        {/* Exit Confirmation Overlay (Protects active Blackjack hands or staged bets) */}
        {showExitConfirm && (
          <div
            role="alertdialog"
            aria-modal="true"
            aria-label="Confirm leaving Blackjack table"
            className="absolute inset-0 z-40 bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-4"
            onClick={() => setShowExitConfirm(false)}
          >
            <div
              className="w-full max-w-sm rounded-2xl bg-[#0b1f14] border-2 border-[#e5c56b] p-5 text-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="text-[11px] font-black tracking-[0.2em] uppercase text-[#ecd280]/85 mb-1">
                {phase === 'dealer_turn'
                  ? 'DEALER TURN IN PROGRESS'
                  : phase === 'player_turn'
                    ? 'HAND IN PROGRESS'
                    : 'ACTIVE TABLE BET'}
              </div>
              <h3 className="text-base font-black tracking-wide text-white mb-2">
                {phase === 'dealer_turn'
                  ? 'Dealer is Finishing the Hand'
                  : phase === 'player_turn'
                    ? 'Your Hand is Still in Play'
                    : 'Leave Blackjack Table?'}
              </h3>
              <p className="text-xs text-slate-200/90 leading-relaxed mb-4">
                {phase === 'dealer_turn'
                  ? `Dealer is drawing cards for your ${activeTotalBet} CB hand. Stay to watch, or settle automatically before exiting.`
                  : phase === 'player_turn'
                    ? `You have an active ${activeTotalBet} CB hand at the table. Leaving now forfeits the unfinished round.`
                    : `You have ${totalStagedBet} CB placed on the betting circles (not dealt yet). Are you sure you want to leave?`}
              </p>
              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (!soundMuted) soundEngine.playUiClick();
                    setShowExitConfirm(false);
                  }}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 border border-emerald-300/70 text-white text-xs font-black tracking-wider uppercase cursor-pointer shadow transition"
                >
                  {phase === 'betting' ? 'Keep Betting' : 'Return to Hand'}
                </button>
                <button
                  type="button"
                  onClick={handleConfirmExitTable}
                  className="px-3.5 py-2 rounded-lg bg-rose-900/80 hover:bg-rose-700 border border-rose-400/50 text-rose-100 text-xs font-bold tracking-wider uppercase cursor-pointer transition"
                >
                  {phase === 'dealer_turn'
                    ? 'Settle & Exit'
                    : phase === 'player_turn'
                      ? 'Forfeit & Exit'
                      : 'Exit Table'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* =====================================================================
          SLEEK DARK BOTTOM HUD BAR (UTILITY ICONS | BALANCE / BET / WIN | 5 CHIPS)
         ===================================================================== */}
      <div
        className="relative z-30 w-full h-[54px] px-3 sm:px-5 flex items-center justify-between border-t-2 border-[#475569]"
        style={{
          background: 'linear-gradient(180deg, #1e2430 0%, #0d1017 55%, #06080c 100%)',
        }}
      >
        {/* Left cluster: 5 circular metallic utility icons matching reference UI */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setSoundMuted((prev) => !prev);
            }}
            className="w-8 h-8 rounded-full bg-[#1e293b] hover:bg-[#334155] border border-slate-400/60 flex items-center justify-center text-slate-200 text-xs shadow cursor-pointer"
            title={soundMuted ? 'Unmute Sound' : 'Mute Sound'}
          >
            {soundMuted ? '🔇' : '🎧'}
          </button>
          <button
            type="button"
            onClick={() => {
              if (!soundMuted) soundEngine.playUiClick();
              setShowPaytableModal((prev) => !prev);
            }}
            className="w-8 h-8 rounded-full bg-[#1e293b] hover:bg-[#334155] border border-slate-400/60 flex items-center justify-center text-slate-200 text-xs font-black shadow cursor-pointer"
            title="Table Rules & Payouts"
          >
            ?
          </button>
          <button
            type="button"
            onClick={handleRebet}
            disabled={phase === 'player_turn' || phase === 'dealer_turn'}
            className="w-8 h-8 rounded-full bg-[#1e293b] hover:bg-[#334155] disabled:opacity-40 border border-slate-400/60 flex items-center justify-center text-slate-200 text-xs font-black shadow cursor-pointer"
            title="Rebet Last Stake"
          >
            ↻
          </button>
        </div>

        {/* Center readout: BALANCE | BET | WIN */}
        <div className="flex items-center gap-4 sm:gap-8 text-xs sm:text-[15px] font-bold tracking-wide">
          <div>
            <span className="text-slate-300 mr-1.5">BALANCE:</span>
            <span className="text-white font-black tabular-nums">
              {cerbuckBalance.toFixed(2)} CB
            </span>
          </div>
          <div>
            <span className="text-slate-300 mr-1.5">BET:</span>
            <span className="text-[#00e5ff] font-black tabular-nums">
              {activeTotalBet.toFixed(2)} CB
            </span>
          </div>
          <div>
            <span className="text-slate-300 mr-1.5">WIN:</span>
            <span className="text-[#22c55e] font-black tabular-nums">
              {lastWinCerbuck.toFixed(2)} CB
            </span>
          </div>
        </div>

        {/* Right cluster: 5-chip 3D casino chip selector (1, 5, 25, 100, 500) */}
        <div className="flex items-center gap-1 sm:gap-1.5 -mt-4">
          {CHIP_THEMES.filter((c) =>
            (CASINO_CHIP_DENOMINATIONS as readonly number[]).includes(c.denom),
          ).map((chip) => {
            const isSel = selectedChip === chip.denom;
            return (
              <button
                key={chip.denom}
                type="button"
                onClick={() => {
                  if (!soundMuted) soundEngine.playCasinoChipClink();
                  setSelectedChip(chip.denom);
                  addChipToSpot('center', chip.denom);
                }}
                className={`relative flex flex-col items-center cursor-pointer transition-transform ${
                  isSel ? '-translate-y-2 scale-110' : 'hover:-translate-y-1 opacity-90'
                }`}
                title={`Select ${chip.denom} CerBucks Chip & Add to Bet`}
              >
                <TopDownCasinoChipSvg theme={chip} size={44} selected={isSel} />
                {isSel && (
                  <div className="flex items-center gap-2 -mt-0.5 text-[9px] text-white font-black">
                    <span>◄</span>
                    <span>►</span>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
