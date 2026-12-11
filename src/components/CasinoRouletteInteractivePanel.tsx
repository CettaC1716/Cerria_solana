import React, { useEffect, useMemo, useRef, useState } from 'react';
import { soundEngine } from '../game/audio';
import {
  AMERICAN_ROULETTE_WHEEL_ORDER,
  CASINO_CHIP_DENOMINATIONS,
  buildRouletteOutsideSpot,
  buildRouletteStraightSpot,
  evaluateRouletteMultiBetSpin,
  getRoulettePocketColor,
  pickRandomRoulettePocket,
  type CasinoChipDenomination,
  type RoulettePocketId,
  type RouletteTableBetSpot,
} from '../game/cerriaGrandCasinoRules';
import type { CasinoWinBannerPayload } from './CasinoWinBanner';

export interface CasinoRouletteInteractivePanelProps {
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

interface PlacedRouletteBet {
  spot: RouletteTableBetSpot;
  amountCerbuck: number;
}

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

const TopDownCasinoChipSvg: React.FC<{
  theme: ChipTheme;
  size?: number;
  selected?: boolean;
  customLabel?: string;
}> = ({ theme, size = 44, selected = false, customLabel }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    className="overflow-visible select-none"
    style={{
      filter: selected
        ? 'drop-shadow(0 0 10px rgba(250,204,21,0.9)) drop-shadow(0 4px 6px rgba(0,0,0,0.85))'
        : 'drop-shadow(0 3px 5px rgba(0,0,0,0.85))',
    }}
  >
    <defs>
      <radialGradient id={`rl-chip-grad-${theme.denom}`} cx="36%" cy="30%" r="70%">
        <stop offset="0%" stopColor={theme.bodyHex} />
        <stop offset="100%" stopColor={theme.darkHex} />
      </radialGradient>
    </defs>
    <circle
      cx="32"
      cy="32"
      r="29"
      fill={`url(#rl-chip-grad-${theme.denom})`}
      stroke="#090d16"
      strokeWidth="1.5"
    />
    {[0, 60, 120, 180, 240, 300].map((deg) => (
      <g key={deg} transform={`rotate(${deg} 32 32)`}>
        <rect x="27.5" y="3" width="9" height="7" rx="1.5" fill={theme.stripeHex} />
        <rect x="30.5" y="3" width="3" height="7" fill={theme.bodyHex} />
      </g>
    ))}
    <circle
      cx="32"
      cy="32"
      r="21.5"
      fill={`url(#rl-chip-grad-${theme.denom})`}
      stroke={theme.ringHex}
      strokeWidth="1.5"
      strokeDasharray="4 3"
    />
    <circle cx="32" cy="32" r="15.5" fill="#f8fafc" stroke={theme.bodyHex} strokeWidth="2" />
    <text
      x="32"
      y="36.5"
      textAnchor="middle"
      fill="#0f172a"
      fontSize={(customLabel ?? theme.label).length >= 3 ? '11.5' : '14'}
      fontWeight="900"
      fontFamily="system-ui, -apple-system, sans-serif"
    >
      {customLabel ?? theme.label}
    </text>
  </svg>
);

// Horizontal 3-row x 12-column layout matching the 3D Grand Casino Roulette Table 1-to-1:
// Top row:    3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33, 36  -> 2:1 (col_3)
// Middle row: 2, 5, 8, 11, 14, 17, 20, 23, 26, 29, 32, 35  -> 2:1 (col_2)
// Bottom row: 1, 4, 7, 10, 13, 16, 19, 22, 25, 28, 31, 34  -> 2:1 (col_1)
const HORIZONTAL_ROULETTE_ROWS: ReadonlyArray<{
  rowNumbers: ReadonlyArray<number>;
  columnKey: 'col_3' | 'col_2' | 'col_1';
}> = [
  { rowNumbers: [3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33, 36], columnKey: 'col_3' },
  { rowNumbers: [2, 5, 8, 11, 14, 17, 20, 23, 26, 29, 32, 35], columnKey: 'col_2' },
  { rowNumbers: [1, 4, 7, 10, 13, 16, 19, 22, 25, 28, 31, 34], columnKey: 'col_1' },
];

// Authentic French Call-Bet Racetrack sections printed at the top of the 3D Roulette felt
const FRENCH_RACETRACK_SECTIONS: ReadonlyArray<{
  id: string;
  label: string;
  numbers: ReadonlyArray<RoulettePocketId>;
}> = [
  {
    id: 'racetrack_voisins',
    label: 'VOISINS DU ZERO',
    numbers: ['0', '2', '3', '4', '7', '12', '15', '18', '19', '21', '22', '25', '26', '28', '29', '32', '35'],
  },
  {
    id: 'racetrack_tiers',
    label: 'TIERS DU CYLINDRE',
    numbers: ['5', '8', '10', '11', '13', '16', '23', '24', '27', '30', '33', '36'],
  },
  {
    id: 'racetrack_orphelins',
    label: 'ORPHELINS',
    numbers: ['1', '6', '9', '14', '17', '20', '31', '34'],
  },
];

export const CasinoRouletteInteractivePanel: React.FC<CasinoRouletteInteractivePanelProps> = ({
  isActive,
  cerbuckBalance,
  onClose,
  onRegisterCloseGuard,
  onDebitStake,
  onSettleTableGame,
  onShowWinBanner,
  onClearWinBanner,
}) => {
  const [selectedChip, setSelectedChip] = useState<CasinoChipDenomination>(25);
  const [placedBets, setPlacedBets] = useState<Record<string, PlacedRouletteBet>>(() => {
    const redSpot = buildRouletteOutsideSpot('red');
    return { [redSpot.id]: { spot: redSpot, amountCerbuck: 25 } };
  });
  const [betHistoryStack, setBetHistoryStack] = useState<
    Array<{ spot: RouletteTableBetSpot; delta: number }>
  >([]);
  const [lastRoundBets, setLastRoundBets] = useState<Record<string, PlacedRouletteBet>>({});
  const [hoveredRacetrackIds, setHoveredRacetrackIds] = useState<ReadonlySet<string> | null>(null);

  const [isSpinning, setIsSpinning] = useState<boolean>(false);
  const [activeSpinStake, setActiveSpinStake] = useState<number>(0);
  const [hasModifiedStagedBets, setHasModifiedStagedBets] = useState<boolean>(false);
  const [showExitConfirm, setShowExitConfirm] = useState<boolean>(false);
  const [wheelAngleDeg, setWheelAngleDeg] = useState<number>(0);
  const [ballAngleDeg, setBallAngleDeg] = useState<number>(0);
  const [ballRadiusPx, setBallRadiusPx] = useState<number>(125);

  const [lastPocket, setLastPocket] = useState<RoulettePocketId>('21');
  const [historyPockets, setHistoryPockets] = useState<RoulettePocketId[]>([
    '21',
    '33',
    '16',
    '0',
    '19',
    '4',
    '25',
    '14',
    '32',
    '00',
  ]);
  const [lastWinCerbuck, setLastWinCerbuck] = useState<number>(0);
  const [statusBanner, setStatusBanner] = useState<string>(
    'Place chips on the felt layout or call-bet strip, then press SPIN',
  );
  const [showPaytableModal, setShowPaytableModal] = useState<boolean>(false);
  const [soundMuted, setSoundMuted] = useState<boolean>(false);
  const [clockText, setClockText] = useState<string>('18:40');

  const rafRef = useRef<number | null>(null);
  const pendingSettlementRef = useRef<(() => void) | null>(null);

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
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (pendingSettlementRef.current) {
        pendingSettlementRef.current();
        pendingSettlementRef.current = null;
      }
    };
  }, []);

  const totalStakedCerbuck = useMemo(() => {
    let sum = 0;
    for (const key of Object.keys(placedBets)) {
      sum += placedBets[key].amountCerbuck;
    }
    return sum;
  }, [placedBets]);

  const attemptCloseRef = useRef<() => void>(() => {});
  attemptCloseRef.current = () => {
    if (showExitConfirm) {
      if (!soundMuted) soundEngine.playUiClick();
      setShowExitConfirm(false);
      return;
    }
    if (isSpinning || (hasModifiedStagedBets && totalStakedCerbuck > 0)) {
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
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (pendingSettlementRef.current) {
      pendingSettlementRef.current();
      pendingSettlementRef.current = null;
    }
    setIsSpinning(false);
    setShowExitConfirm(false);
    if (!soundMuted) soundEngine.playUiCancel();
    onClose();
  };

  const placeChipOnSpot = (spot: RouletteTableBetSpot, amount: number = selectedChip) => {
    if (isSpinning) return;
    onClearWinBanner?.();
    if (!soundMuted) soundEngine.playCasinoChipClink();
    setHasModifiedStagedBets(true);
    setPlacedBets((prev) => {
      const existing = prev[spot.id];
      const nextAmt = Math.min(5000, (existing?.amountCerbuck ?? 0) + amount);
      return {
        ...prev,
        [spot.id]: { spot, amountCerbuck: nextAmt },
      };
    });
    setBetHistoryStack((prev) => [...prev, { spot, delta: amount }]);
  };

  const placeRacetrackSectionBet = (section: (typeof FRENCH_RACETRACK_SECTIONS)[number]) => {
    if (isSpinning) return;
    onClearWinBanner?.();
    if (!soundMuted) soundEngine.playCasinoChipClink(3);
    setHasModifiedStagedBets(true);
    const chipAmt = selectedChip;
    const addedActions: Array<{ spot: RouletteTableBetSpot; delta: number }> = [];
    setPlacedBets((prev) => {
      const next = { ...prev };
      for (const pocketId of section.numbers) {
        const spot = buildRouletteStraightSpot(pocketId);
        const cur = next[spot.id];
        next[spot.id] = {
          spot,
          amountCerbuck: Math.min(5000, (cur?.amountCerbuck ?? 0) + chipAmt),
        };
        addedActions.push({ spot, delta: chipAmt });
      }
      return next;
    });
    setBetHistoryStack((prev) => [...prev, ...addedActions]);
    setStatusBanner(
      `${section.label} placed (${section.numbers.length} numbers × ${chipAmt} CB)`,
    );
  };

  const handleDoubleAllBets = () => {
    if (isSpinning || totalStakedCerbuck <= 0) return;
    onClearWinBanner?.();
    if (!soundMuted) soundEngine.playCasinoChipClink(2);
    setHasModifiedStagedBets(true);
    const addedActions: Array<{ spot: RouletteTableBetSpot; delta: number }> = [];
    setPlacedBets((prev) => {
      const next: Record<string, PlacedRouletteBet> = {};
      for (const k of Object.keys(prev)) {
        const cur = prev[k];
        const doubled = Math.min(5000, cur.amountCerbuck * 2);
        const delta = doubled - cur.amountCerbuck;
        next[k] = { spot: cur.spot, amountCerbuck: doubled };
        if (delta > 0) addedActions.push({ spot: cur.spot, delta });
      }
      return next;
    });
    if (addedActions.length > 0) {
      setBetHistoryStack((prev) => [...prev, ...addedActions]);
    }
    setStatusBanner('All active table bets doubled (2x)');
  };

  const handleUndoChip = () => {
    if (isSpinning || betHistoryStack.length === 0) return;
    onClearWinBanner?.();
    if (!soundMuted) soundEngine.playUiCancel();
    const lastAction = betHistoryStack[betHistoryStack.length - 1];
    setBetHistoryStack((prev) => prev.slice(0, -1));
    setPlacedBets((prev) => {
      const cur = prev[lastAction.spot.id];
      if (!cur) return prev;
      const nextAmt = cur.amountCerbuck - lastAction.delta;
      if (nextAmt <= 0) {
        const clone = { ...prev };
        delete clone[lastAction.spot.id];
        return clone;
      }
      return {
        ...prev,
        [lastAction.spot.id]: { ...cur, amountCerbuck: nextAmt },
      };
    });
  };

  const handleClearBets = () => {
    if (isSpinning) return;
    onClearWinBanner?.();
    if (!soundMuted) soundEngine.playUiCancel();
    setPlacedBets({});
    setBetHistoryStack([]);
    setHasModifiedStagedBets(false);
    setStatusBanner('Bets cleared · Click any number or outside bet to place chips');
  };

  const handleRebet = () => {
    if (isSpinning) return;
    onClearWinBanner?.();
    setHasModifiedStagedBets(true);
    const keys = Object.keys(lastRoundBets);
    if (keys.length === 0) {
      const redSpot = buildRouletteOutsideSpot('red');
      setPlacedBets({ [redSpot.id]: { spot: redSpot, amountCerbuck: selectedChip } });
      return;
    }
    if (!soundMuted) soundEngine.playCasinoChipClink();
    setPlacedBets(lastRoundBets);
    setStatusBanner('Previous bets restored · Press SPIN when ready');
  };

  const executeSpin = (quickMode: boolean) => {
    if (!isActive || isSpinning) return;
    onClearWinBanner?.();

    let activeBetsMap = placedBets;
    if (Object.keys(activeBetsMap).length === 0) {
      const fallbackSpot = buildRouletteOutsideSpot('red');
      activeBetsMap = {
        [fallbackSpot.id]: { spot: fallbackSpot, amountCerbuck: selectedChip },
      };
      setPlacedBets(activeBetsMap);
    }

    let stakeSum = 0;
    for (const k of Object.keys(activeBetsMap)) {
      stakeSum += activeBetsMap[k].amountCerbuck;
    }

    const debit = onDebitStake(stakeSum);
    if (!debit.ok) {
      if (!soundMuted) soundEngine.playHit();
      setStatusBanner(debit.message);
      return;
    }

    setLastRoundBets(activeBetsMap);
    setLastWinCerbuck(0);
    setActiveSpinStake(stakeSum);
    setHasModifiedStagedBets(false);
    setShowExitConfirm(false);
    setIsSpinning(true);

    const winningPocket = pickRandomRoulettePocket();
    const betsList = Object.keys(activeBetsMap).map((k) => ({
      spot: activeBetsMap[k].spot,
      stakeCerbuck: activeBetsMap[k].amountCerbuck,
    }));
    const evalRes = evaluateRouletteMultiBetSpin(betsList, winningPocket);
    const winColor = getRoulettePocketColor(winningPocket).toUpperCase();
    const summary =
      evalRes.totalPayoutCerbuck > 0
        ? `Pocket ${winningPocket} (${winColor}) · Won +${evalRes.totalPayoutCerbuck} CB`
        : `Pocket ${winningPocket} (${winColor}) · No winning bets`;

    pendingSettlementRef.current = () => {
      pendingSettlementRef.current = null;
      onSettleTableGame(evalRes.totalPayoutCerbuck, evalRes.xpEarned, `ROULETTE: ${summary}`);
    };

    const totalPockets = AMERICAN_ROULETTE_WHEEL_ORDER.length;
    const pocketIdx = Math.max(0, AMERICAN_ROULETTE_WHEEL_ORDER.indexOf(winningPocket));
    const sliceDeg = 360 / totalPockets;
    const pocketLocalDeg = pocketIdx * sliceDeg;

    const startWheel = wheelAngleDeg % 360;
    const targetWheel = startWheel + (quickMode ? 720 : 1440) + Math.random() * 180;
    const finalWheelMod = ((targetWheel % 360) + 360) % 360;
    const targetBallFinalMod = (finalWheelMod + pocketLocalDeg) % 360;
    const startBall = ((ballAngleDeg % 360) + 360) % 360;
    const targetBall =
      startBall - (quickMode ? 720 : 1800) - ((startBall - targetBallFinalMod + 360) % 360);

    const durationMs = quickMode ? 650 : 2850;
    const startTime = performance.now();
    let lastTickMilestone = 0;

    setStatusBanner(quickMode ? 'Quick spinning the wheel...' : 'No more bets · Wheel spinning...');

    const animateWheel = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      const easeOut = 1 - Math.pow(1 - t, 3.4);

      const curWheel = startWheel + (targetWheel - startWheel) * easeOut;
      const curBall = startBall + (targetBall - startBall) * easeOut;

      const dropProgress = t < 0.58 ? 0 : (t - 0.58) / 0.42;
      const bounce =
        t > 0.72 ? Math.abs(Math.sin((t - 0.72) * 28)) * (1 - t) * 14 : 0;
      const curRadius = 125 - dropProgress * 49.5 + bounce;

      setWheelAngleDeg(curWheel);
      setBallAngleDeg(curBall);
      setBallRadiusPx(curRadius);

      const tickMilestone = Math.floor(Math.abs(curBall - startBall) / 42);
      if (!soundMuted && tickMilestone > lastTickMilestone) {
        lastTickMilestone = tickMilestone;
        soundEngine.playWheelPegTick(1 - t * 0.6);
      }

      if (t < 1) {
        rafRef.current = window.requestAnimationFrame(animateWheel);
        return;
      }

      rafRef.current = null;
      setIsSpinning(false);
      setShowExitConfirm(false);
      setLastPocket(winningPocket);
      setHistoryPockets((prev) => [winningPocket, ...prev].slice(0, 12));
      setLastWinCerbuck(evalRes.totalPayoutCerbuck);

      if (!soundMuted) {
        if (evalRes.totalPayoutCerbuck >= stakeSum * 5) {
          soundEngine.playCasinoJackpotFanfare(true);
        } else if (evalRes.totalPayoutCerbuck > 0) {
          soundEngine.playCasinoJackpotFanfare(false);
        } else {
          soundEngine.playHit();
        }
      }

      setStatusBanner(summary);
      if (evalRes.totalPayoutCerbuck > 0) {
        const isJackpotHit = evalRes.totalPayoutCerbuck >= stakeSum * 10;
        onShowWinBanner?.({
          tier: isJackpotHit ? 'jackpot' : 'standard',
          title: isJackpotHit ? 'ROULETTE JACKPOT!' : 'ROULETTE WIN!',
          subtitle: `Pocket #${winningPocket} · ${winColor}`,
          payoutCerbuck: evalRes.totalPayoutCerbuck,
        });
      }
      pendingSettlementRef.current?.();
    };

    rafRef.current = window.requestAnimationFrame(animateWheel);
  };

  // Neighboring pockets around lastPocket for the CLOSE UP zoomed pocket window
  const closeUpNeighbors = useMemo(() => {
    const order = AMERICAN_ROULETTE_WHEEL_ORDER;
    const len = order.length;
    const idx = Math.max(0, order.indexOf(lastPocket));
    return [
      order[(idx - 2 + len) % len],
      order[(idx - 1 + len) % len],
      order[idx],
      order[(idx + 1) % len],
      order[(idx + 2) % len],
    ];
  }, [lastPocket]);

  const renderSpotChipOverlay = (spotId: string) => {
    const entry = placedBets[spotId];
    if (!entry || entry.amountCerbuck <= 0) return null;
    const theme = getChipTheme(entry.amountCerbuck);
    return (
      <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
        <TopDownCasinoChipSvg
          theme={theme}
          size={30}
          customLabel={
            entry.amountCerbuck >= 1000
              ? `${(entry.amountCerbuck / 1000).toFixed(1)}K`
              : String(entry.amountCerbuck)
          }
        />
      </div>
    );
  };

  const zeroSpot = useMemo(() => buildRouletteStraightSpot('0'), []);
  const doubleZeroSpot = useMemo(() => buildRouletteStraightSpot('00'), []);
  const dozen1Spot = useMemo(() => buildRouletteOutsideSpot('dozen_1'), []);
  const dozen2Spot = useMemo(() => buildRouletteOutsideSpot('dozen_2'), []);
  const dozen3Spot = useMemo(() => buildRouletteOutsideSpot('dozen_3'), []);
  const lowSpot = useMemo(() => buildRouletteOutsideSpot('low_1_18'), []);
  const evenSpot = useMemo(() => buildRouletteOutsideSpot('even'), []);
  const redSpot = useMemo(() => buildRouletteOutsideSpot('red'), []);
  const blackSpot = useMemo(() => buildRouletteOutsideSpot('black'), []);
  const oddSpot = useMemo(() => buildRouletteOutsideSpot('odd'), []);
  const highSpot = useMemo(() => buildRouletteOutsideSpot('high_19_36'), []);
  const columnSpots = useMemo(
    () => ({
      col_1: buildRouletteOutsideSpot('col_1'),
      col_2: buildRouletteOutsideSpot('col_2'),
      col_3: buildRouletteOutsideSpot('col_3'),
    }),
    [],
  );

  const totalPockets = AMERICAN_ROULETTE_WHEEL_ORDER.length;
  const sliceAngleDeg = 360 / totalPockets;

  return (
    <div className="relative w-full rounded-[24px] overflow-hidden shadow-[0_28px_70px_rgba(0,0,0,0.92)] border-[3px] border-[#2b3548] bg-[#0a0f18] select-none">
      {/* =====================================================================
          MAIN FULL-BLEED EMERALD BAIZE ROULETTE SURFACE (MATCHES BLACKJACK HEIGHT)
         ===================================================================== */}
      <div
        className="relative w-full min-h-[540px] sm:min-h-[610px] lg:h-[610px] pt-3.5 pb-[112px] sm:pb-[122px] px-3.5 sm:px-6 flex flex-col justify-between overflow-hidden"
        style={{
          background:
            'radial-gradient(ellipse 84% 80% at 42% 46%, #1f8441 0%, #13612d 54%, #093b19 88%, #05200d 100%)',
        }}
      >
        {/* Subtle overhead chandelier spotlight & felt vignette */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            backgroundImage:
              'radial-gradient(circle at 38% 34%, rgba(255,248,220,0.09) 0%, transparent 50%), radial-gradient(circle at 80% 50%, rgba(253,224,71,0.07) 0%, transparent 38%), radial-gradient(circle at 50% 50%, transparent 62%, rgba(0,0,0,0.48) 100%)',
          }}
        />

        {/* ===================================================================
            TOP STRIP: TITLE + LIVE STATUS + HISTORY + CLOSE UP
           =================================================================== */}
        <div className="relative z-20 shrink-0 flex flex-wrap items-center justify-between gap-2.5 mb-2">
          {/* Left: Table Title & Live Status */}
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-xs sm:text-sm font-black tracking-[0.18em] text-[#f3da8a] uppercase whitespace-nowrap">
              GRAND ROULETTE
            </span>
            <span className="text-[#ecd280]/40" aria-hidden="true">
              ·
            </span>
            <span className="text-xs sm:text-[13px] font-semibold text-emerald-100/95 truncate">
              {statusBanner}
            </span>
          </div>

          {/* Right: HISTORY Strip + CLOSE UP Zoomed Pocket Window */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1 bg-black/55 border border-[#e5c56b]/45 rounded-lg px-2 py-1">
              <span className="text-[10px] font-black tracking-wider text-[#ecd280]/90 mr-1">
                HISTORY
              </span>
              {historyPockets.slice(0, 8).map((pId, i) => {
                const col = getRoulettePocketColor(pId);
                const bg = col === 'green' ? '#15803d' : col === 'red' ? '#b91c1c' : '#111827';
                return (
                  <button
                    key={`${pId}-${i}`}
                    type="button"
                    disabled={isSpinning}
                    onClick={() => placeChipOnSpot(buildRouletteStraightSpot(pId))}
                    className={`w-6 h-6 rounded flex items-center justify-center text-[11px] font-black tabular-nums text-white border transition hover:scale-110 hover:brightness-125 cursor-pointer disabled:cursor-default ${
                      i === 0
                        ? 'border-[#fde047] ring-1 ring-[#fde047]/65 scale-105'
                        : 'border-white/20 opacity-85'
                    }`}
                    style={{ background: bg }}
                    title={`Quick bet ${selectedChip} CB on ${pId}`}
                  >
                    {pId}
                  </button>
                );
              })}
            </div>

            <div className="hidden md:flex items-center gap-1.5 bg-black/60 border border-[#e5c56b]/45 rounded-lg px-2 py-1">
              <span className="text-[10px] font-black tracking-wider text-[#ecd280]/90">
                CLOSE UP
              </span>
              <div className="flex items-center rounded overflow-hidden border border-[#e5c56b]/60">
                {closeUpNeighbors.map((pId, idx) => {
                  const col = getRoulettePocketColor(pId);
                  const bg = col === 'green' ? '#15803d' : col === 'red' ? '#b91c1c' : '#111827';
                  const isCenter = idx === 2;
                  return (
                    <div
                      key={`${pId}-${idx}`}
                      className={`w-6 h-6 flex items-center justify-center text-[10px] font-black text-white relative ${
                        idx < 4 ? 'border-r border-[#e5c56b]/45' : ''
                      } ${isCenter ? 'ring-1 ring-inset ring-amber-300' : 'opacity-80'}`}
                      style={{ background: bg }}
                    >
                      <span>{pId}</span>
                      {isCenter && !isSpinning && (
                        <span
                          aria-hidden="true"
                          className="absolute -bottom-0.5 right-0.5 w-2 h-2 rounded-full bg-white shadow"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              data-grand-casino-close-btn="true"
              onClick={() => attemptCloseRef.current()}
              aria-label="Leave Roulette Table"
              title="Leave Roulette Table (Esc)"
              className="w-8 h-8 rounded-lg bg-black/65 hover:bg-rose-700/85 border border-[#e5c56b]/45 hover:border-rose-300/70 text-[#ecd280] hover:text-white flex items-center justify-center text-xs font-black transition cursor-pointer shadow"
            >
              ✕
            </button>
          </div>
        </div>

        {/* ===================================================================
            MAIN 2-COLUMN HORIZONTAL TABLE SURFACE
            - Left (col-span-8): Horizontal Emerald Baize Felt Grid
            - Right (col-span-4): High-Relief 3D Perspective Roulette Wheel
           =================================================================== */}
        <div className="relative z-20 flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-center">
          {/* -----------------------------------------------------------------
              LEFT / CENTER: HORIZONTAL EMERALD BAIZE BETTING LAYOUT
             ----------------------------------------------------------------- */}
          <div className="lg:col-span-8 flex flex-col justify-center">
            <div
              className="rounded-[10px] p-2.5 sm:p-3.5 border-2 border-[#e5c56b]/85 shadow-[inset_0_0_24px_rgba(0,0,0,0.38),0_12px_26px_rgba(0,0,0,0.45)]"
              style={{
                background:
                  'linear-gradient(180deg, rgba(16, 94, 42, 0.94) 0%, rgba(12, 74, 32, 0.96) 100%)',
              }}
            >
              {/* TOP CALL-BET RACETRACK STRIP */}
              <div className="grid grid-cols-3 gap-1.5 mb-2.5 pb-2.5 border-b border-[#e5c56b]/55">
                {FRENCH_RACETRACK_SECTIONS.map((sec) => (
                  <button
                    key={sec.id}
                    type="button"
                    disabled={isSpinning}
                    onMouseEnter={() => setHoveredRacetrackIds(new Set(sec.numbers))}
                    onMouseLeave={() => setHoveredRacetrackIds(null)}
                    onClick={() => placeRacetrackSectionBet(sec)}
                    className="py-2 px-2 rounded border border-[#e5c56b]/60 bg-[#0d4d21]/80 hover:bg-[#1a7a38] hover:border-[#fde047] text-[10px] sm:text-[11px] font-black tracking-[0.14em] text-[#f4df9b] transition cursor-pointer disabled:opacity-45"
                    title={`Place ${selectedChip} CB on each number in ${sec.label}`}
                  >
                    {sec.label}
                  </button>
                ))}
              </div>

              {/* MAIN HORIZONTAL BETTING MATRIX */}
              <div className="w-full overflow-x-auto">
                <div className="min-w-[600px]">
                  {/* ROW GROUP 1: [0 / 00] + [3x12 Numbers] + [2:1 Columns] */}
                  <div className="grid grid-cols-[52px_1fr_52px] border-2 border-[#e5c56b]">
                    {/* Left 0 & 00 Column */}
                    <div className="grid grid-rows-2 border-r-2 border-[#e5c56b]">
                      {[zeroSpot, doubleZeroSpot].map((zSpot, idx) => {
                        const pocketStr = idx === 0 ? '0' : '00';
                        const isWin = !isSpinning && lastPocket === pocketStr;
                        const isRaceHover = hoveredRacetrackIds?.has(pocketStr) ?? false;
                        return (
                          <button
                            key={zSpot.id}
                            type="button"
                            onClick={() => placeChipOnSpot(zSpot)}
                            disabled={isSpinning}
                            className={`relative flex items-center justify-center text-sm sm:text-base font-black text-white bg-[#137534] hover:bg-[#199142] transition cursor-pointer ${
                              idx === 0 ? 'border-b-2 border-[#e5c56b]' : ''
                            } ${
                              isWin
                                ? 'ring-2 ring-inset ring-amber-300 shadow-[inset_0_0_16px_rgba(253,224,71,0.85)]'
                                : isRaceHover
                                  ? 'ring-2 ring-inset ring-[#fde047]/80 brightness-125'
                                  : ''
                            }`}
                            title={`Straight Up ${pocketStr} (35:1)`}
                          >
                            <span>{pocketStr}</span>
                            {renderSpotChipOverlay(zSpot.id)}
                          </button>
                        );
                      })}
                    </div>

                    {/* Center 3 Rows x 12 Columns of Numbers (1..36) */}
                    <div className="grid grid-rows-3">
                      {HORIZONTAL_ROULETTE_ROWS.map((rowObj, rIdx) => (
                        <div
                          key={rowObj.columnKey}
                          className={`grid grid-cols-12 h-[48px] sm:h-[60px] ${
                            rIdx < 2 ? 'border-b border-[#e5c56b]/90' : ''
                          }`}
                        >
                          {rowObj.rowNumbers.map((num, cIdx) => {
                            const pId = String(num) as RoulettePocketId;
                            const spot = buildRouletteStraightSpot(pId);
                            const pColor = getRoulettePocketColor(pId);
                            const cellBg = pColor === 'red' ? '#9f1818' : '#12161f';
                            const isWinningNum = !isSpinning && lastPocket === pId;
                            const isRaceHover = hoveredRacetrackIds?.has(pId) ?? false;
                            return (
                              <button
                                key={spot.id}
                                type="button"
                                onClick={() => placeChipOnSpot(spot)}
                                disabled={isSpinning}
                                className={`relative flex items-center justify-center text-xs sm:text-sm font-black text-white hover:brightness-125 transition cursor-pointer ${
                                  cIdx < 11 ? 'border-r border-[#e5c56b]/85' : ''
                                } ${
                                  isWinningNum
                                    ? 'ring-2 ring-inset ring-[#fde047] shadow-[inset_0_0_16px_rgba(253,224,71,0.9)] z-10'
                                    : isRaceHover
                                      ? 'ring-2 ring-inset ring-[#fde047]/80 brightness-125'
                                      : ''
                                }`}
                                style={{ background: cellBg }}
                                title={`Straight Up ${num} (35:1)`}
                              >
                                <span>{num}</span>
                                {renderSpotChipOverlay(spot.id)}
                              </button>
                            );
                          })}
                        </div>
                      ))}
                    </div>

                    {/* Right 2:1 Column Bets */}
                    <div className="grid grid-rows-3 border-l-2 border-[#e5c56b]">
                      {HORIZONTAL_ROULETTE_ROWS.map((rowObj, rIdx) => {
                        const cSpot = columnSpots[rowObj.columnKey];
                        return (
                          <button
                            key={cSpot.id}
                            type="button"
                            onClick={() => placeChipOnSpot(cSpot)}
                            disabled={isSpinning}
                            className={`relative flex items-center justify-center text-xs font-black text-[#f6e3a4] bg-[#0f5b28] hover:bg-[#197c3a] transition cursor-pointer ${
                              rIdx < 2 ? 'border-b border-[#e5c56b]/90' : ''
                            }`}
                            title={`${cSpot.label} (2:1)`}
                          >
                            <span>2:1</span>
                            {renderSpotChipOverlay(cSpot.id)}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* ROW GROUP 2: DOZENS (1st 12 | 2nd 12 | 3rd 12) */}
                  <div className="grid grid-cols-[52px_1fr_52px]">
                    <div />
                    <div className="grid grid-cols-3 h-[42px] sm:h-[50px] border-x-2 border-b-2 border-[#e5c56b] bg-[#0f5b28]">
                      {[
                        { spot: dozen1Spot, label: '1st 12' },
                        { spot: dozen2Spot, label: '2nd 12' },
                        { spot: dozen3Spot, label: '3rd 12' },
                      ].map((item, idx) => (
                        <button
                          key={item.spot.id}
                          type="button"
                          onClick={() => placeChipOnSpot(item.spot)}
                          disabled={isSpinning}
                          className={`relative flex items-center justify-center text-xs sm:text-sm font-black tracking-wider text-[#f8ecc2] hover:bg-[#1a7c3a] transition cursor-pointer ${
                            idx < 2 ? 'border-r-2 border-[#e5c56b]' : ''
                          }`}
                          title={`Bet on ${item.label} (2:1)`}
                        >
                          <span>{item.label}</span>
                          {renderSpotChipOverlay(item.spot.id)}
                        </button>
                      ))}
                    </div>
                    <div />
                  </div>

                  {/* ROW GROUP 3: OUTSIDE EVEN-MONEY BETS */}
                  <div className="grid grid-cols-[52px_1fr_52px]">
                    <div />
                    <div className="grid grid-cols-6 h-[44px] sm:h-[52px] border-x-2 border-b-2 border-[#e5c56b] bg-[#0f5b28]">
                      {[
                        { spot: lowSpot, label: '1-18', kind: 'text' as const },
                        { spot: evenSpot, label: 'EVEN', kind: 'text' as const },
                        { spot: redSpot, label: 'RED', kind: 'red_diamond' as const },
                        { spot: blackSpot, label: 'BLACK', kind: 'black_diamond' as const },
                        { spot: oddSpot, label: 'ODD', kind: 'text' as const },
                        { spot: highSpot, label: '19-36', kind: 'text' as const },
                      ].map((item, idx) => (
                        <button
                          key={item.spot.id}
                          type="button"
                          onClick={() => placeChipOnSpot(item.spot)}
                          disabled={isSpinning}
                          className={`relative flex items-center justify-center text-xs sm:text-sm font-black tracking-wider text-[#f8ecc2] transition cursor-pointer ${
                            idx < 5 ? 'border-r-2 border-[#e5c56b]' : ''
                          } ${
                            item.kind === 'red_diamond'
                              ? 'bg-[#8f1818] hover:bg-[#b91c1c]'
                              : item.kind === 'black_diamond'
                                ? 'bg-[#12161f] hover:bg-[#1f2937]'
                                : 'hover:bg-[#1a7c3a]'
                          }`}
                          title={`Bet on ${item.label} (1:1)`}
                        >
                          {item.kind === 'red_diamond' || item.kind === 'black_diamond' ? (
                            <span
                              className="w-6 h-4 border-2 border-[#e5c56b] inline-block"
                              style={{
                                transform: 'rotate(45deg) scale(0.85)',
                                background: item.kind === 'red_diamond' ? '#dc2626' : '#090d16',
                              }}
                              aria-label={item.label}
                            />
                          ) : (
                            <span>{item.label}</span>
                          )}
                          {renderSpotChipOverlay(item.spot.id)}
                        </button>
                      ))}
                    </div>
                    <div />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* -----------------------------------------------------------------
              RIGHT: HIGH-RELIEF 3D PERSPECTIVE MAHOGANY & BRASS ROULETTE WHEEL
             ----------------------------------------------------------------- */}
          <div className="lg:col-span-4 flex flex-col items-center justify-center relative h-full min-h-[296px] lg:min-h-0">
            {/* Upper wheel-side accents: crimson chip stack + clickable limits plaque */}
            <div className="w-full flex items-center justify-between px-1 mb-2 lg:mb-0 lg:px-0 lg:absolute lg:top-0 lg:inset-x-0 lg:items-start lg:pointer-events-none z-30">
              <div className="flex items-center gap-1.5 lg:pointer-events-auto">
                <div className="relative flex flex-col items-center">
                  <div className="w-6 h-1.5 rounded-full bg-[#7f1d1d] -mb-1" />
                  <div className="w-6 h-1.5 rounded-full bg-[#dc2626] -mb-1" />
                  <TopDownCasinoChipSvg theme={CHIP_THEMES[1]} size={24} />
                </div>
                <div className="text-[10px] font-bold text-emerald-100/85 leading-tight">
                  <div className="text-[8.5px] tracking-widest text-emerald-200/70">LAST POCKET</div>
                  <div className="text-xs sm:text-[13px] font-black text-[#fde047] tabular-nums">
                    #{lastPocket} · {getRoulettePocketColor(lastPocket).toUpperCase()}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (!soundMuted) soundEngine.playUiClick();
                  setShowPaytableModal((prev) => !prev);
                }}
                className="px-2.5 py-1 rounded-[6px] text-left cursor-pointer transition-transform hover:scale-105 lg:pointer-events-auto"
                style={{
                  background: 'linear-gradient(180deg, #1b4328 0%, #0d2816 80%, #07170c 100%)',
                  border: '1.5px solid #e5c56b',
                  boxShadow: '0 6px 14px rgba(0,0,0,0.65)',
                }}
                title="View Roulette Payouts & Table Limits"
              >
                <div className="flex items-center justify-between gap-2 text-[9.5px] font-black text-white">
                  <span>1 CB</span>
                  <span className="text-emerald-300">MIN</span>
                </div>
                <div className="flex items-center justify-between gap-2 text-[9.5px] font-black text-white">
                  <span>5000 CB</span>
                  <span className="text-emerald-300">MAX</span>
                </div>
                <div className="mt-0.5 pt-0.5 border-t border-white/20 text-center text-[8.5px] font-black tracking-widest text-[#fde047]">
                  PAYOUTS
                </div>
              </button>
            </div>

            {/* 3D Perspective Stage for Sculpted Mahogany Roulette Wheel (centered vertically & horizontally) */}
            <button
              type="button"
              disabled={isSpinning}
              onClick={() => executeSpin(false)}
              title={isSpinning ? 'Wheel spinning...' : 'Click Roulette Wheel to Spin'}
              className="group relative flex items-center justify-center my-auto lg:translate-y-3 cursor-pointer disabled:cursor-default focus:outline-none"
              style={{ perspective: '920px' }}
            >
              {/* Ground table cast shadow beneath the raised 3D mahogany wheel bowl */}
              <div
                aria-hidden="true"
                className="absolute -bottom-2.5 w-[256px] sm:w-[300px] h-[224px] sm:h-[264px] rounded-full pointer-events-none"
                style={{
                  background:
                    'radial-gradient(ellipse at 50% 56%, rgba(0,0,0,0.88) 48%, rgba(0,0,0,0.45) 74%, transparent 100%)',
                  filter: 'blur(8px)',
                }}
              />

              {/* 3D Tilted Bowl Assembly */}
              <div
                className="relative w-[256px] h-[256px] sm:w-[304px] sm:h-[304px] transition-transform duration-300 group-hover:scale-[1.015]"
                style={{
                  transform: 'rotateX(14deg)',
                  transformStyle: 'preserve-3d',
                  transformOrigin: 'center center',
                }}
              >
                {/* Physical 3D cylindrical wooden bowl skirt (extruded depth wall below the rim) */}
                <div
                  aria-hidden="true"
                  className="absolute inset-x-[4px] top-[12px] bottom-[-10px] rounded-full pointer-events-none"
                  style={{
                    background:
                      'linear-gradient(90deg, #1b0802 0%, #5a220d 22%, #8a3c1b 45%, #3d1507 78%, #140501 100%)',
                    borderBottom: '3px solid #9e7736',
                    boxShadow: 'inset 0 -8px 16px rgba(0,0,0,0.85)',
                  }}
                />

                {/* Main Turned Mahogany Bowl + Deep Concave Rotor + Sculpted 3D Brass Turret */}
                <div
                  className="relative w-full h-full rounded-full p-[10px] flex items-center justify-center"
                  style={{
                    background:
                      'radial-gradient(circle at 34% 24%, #a65028 0%, #6d2c12 36%, #3f1607 72%, #1d0802 100%)',
                    border: '3.5px solid #d6b25b',
                    boxShadow:
                      '0 14px 26px rgba(0,0,0,0.82), inset 0 6px 14px rgba(255,228,165,0.42), inset 0 -14px 24px rgba(0,0,0,0.92)',
                  }}
                >
                  <svg viewBox="0 0 320 320" className="w-full h-full overflow-visible">
                    <defs>
                      <radialGradient id="rl-bowl-mahogany-3d" cx="44%" cy="38%" r="58%">
                        <stop offset="0%" stopColor="#120502" />
                        <stop offset="56%" stopColor="#260c04" />
                        <stop offset="76%" stopColor="#5b240f" />
                        <stop offset="90%" stopColor="#8d3f1d" />
                        <stop offset="96%" stopColor="#431808" />
                        <stop offset="100%" stopColor="#1b0702" />
                      </radialGradient>

                      <linearGradient id="rl-bowl-sheen" x1="15%" y1="10%" x2="85%" y2="90%">
                        <stop offset="0%" stopColor="rgba(255,244,210,0.34)" />
                        <stop offset="32%" stopColor="rgba(255,232,170,0.08)" />
                        <stop offset="68%" stopColor="rgba(0,0,0,0.0)" />
                        <stop offset="100%" stopColor="rgba(0,0,0,0.45)" />
                      </linearGradient>

                      <radialGradient id="rl-pocket-ao" cx="50%" cy="50%" r="50%">
                        <stop offset="52%" stopColor="rgba(0,0,0,0.0)" />
                        <stop offset="80%" stopColor="rgba(0,0,0,0.28)" />
                        <stop offset="94%" stopColor="rgba(0,0,0,0.68)" />
                        <stop offset="100%" stopColor="rgba(0,0,0,0.88)" />
                      </radialGradient>

                      <radialGradient id="rl-inner-cone-3d" cx="38%" cy="32%" r="68%">
                        <stop offset="0%" stopColor="#8f3f1d" />
                        <stop offset="48%" stopColor="#56200c" />
                        <stop offset="84%" stopColor="#2b0e04" />
                        <stop offset="100%" stopColor="#140501" />
                      </radialGradient>

                      <radialGradient id="rl-brass-turret-3d" cx="34%" cy="28%" r="68%">
                        <stop offset="0%" stopColor="#fffbeb" />
                        <stop offset="22%" stopColor="#fde047" />
                        <stop offset="55%" stopColor="#ca8a04" />
                        <stop offset="84%" stopColor="#78440a" />
                        <stop offset="100%" stopColor="#3b1f03" />
                      </radialGradient>

                      <linearGradient id="rl-brass-spoke" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#6b3e08" />
                        <stop offset="35%" stopColor="#fef08a" />
                        <stop offset="60%" stopColor="#eab308" />
                        <stop offset="100%" stopColor="#4a2804" />
                      </linearGradient>

                      <radialGradient id="rl-ivory-ball-3d" cx="32%" cy="28%" r="70%">
                        <stop offset="0%" stopColor="#ffffff" />
                        <stop offset="42%" stopColor="#f8fafc" />
                        <stop offset="78%" stopColor="#cbd5e1" />
                        <stop offset="100%" stopColor="#64748b" />
                      </radialGradient>
                    </defs>

                    {/* Outer turned mahogany bowl & grooved wooden ball track */}
                    <circle
                      cx="160"
                      cy="160"
                      r="152"
                      fill="url(#rl-bowl-mahogany-3d)"
                      stroke="#e6c66d"
                      strokeWidth="2.8"
                    />
                    <circle
                      cx="160"
                      cy="160"
                      r="146"
                      fill="none"
                      stroke="rgba(255,230,175,0.22)"
                      strokeWidth="1.2"
                    />
                    <circle
                      cx="160"
                      cy="160"
                      r="138"
                      fill="none"
                      stroke="rgba(0,0,0,0.58)"
                      strokeWidth="4.5"
                    />
                    <circle
                      cx="160"
                      cy="160"
                      r="135"
                      fill="none"
                      stroke="rgba(240,194,102,0.42)"
                      strokeWidth="1.2"
                    />

                    {/* 8 Faceted 3D Brass Canoe Ball Deflectors */}
                    {[0, 45, 90, 135, 180, 225, 270, 315].map((deg, di) => {
                      const isHorizontal = di % 2 === 0;
                      return (
                        <g key={deg} transform={`rotate(${deg} 160 160)`}>
                          {isHorizontal ? (
                            <polygon
                              points="151,29 169,29 164,34 156,34"
                              fill="rgba(0,0,0,0.62)"
                            />
                          ) : (
                            <polygon
                              points="161,21 165,28 161,35 157,28"
                              fill="rgba(0,0,0,0.62)"
                            />
                          )}
                          {isHorizontal ? (
                            <>
                              <polygon
                                points="150,26 170,26 160,22"
                                fill="#fef08a"
                                stroke="#854d0e"
                                strokeWidth="0.6"
                              />
                              <polygon
                                points="150,26 170,26 160,30"
                                fill="#b45309"
                                stroke="#713f12"
                                strokeWidth="0.6"
                              />
                            </>
                          ) : (
                            <>
                              <polygon
                                points="160,18 164,26 160,34"
                                fill="#fef08a"
                                stroke="#854d0e"
                                strokeWidth="0.6"
                              />
                              <polygon
                                points="160,18 156,26 160,34"
                                fill="#b45309"
                                stroke="#713f12"
                                strokeWidth="0.6"
                              />
                            </>
                          )}
                        </g>
                      );
                    })}

                    {/* Deep bevelled outer brass rim framing the sunken rotor well */}
                    <circle
                      cx="160"
                      cy="160"
                      r="124"
                      fill="#090705"
                      stroke="#d4af37"
                      strokeWidth="2.6"
                    />

                    {/* Rotating 38-pocket American Dual-Zero Rotor */}
                    <g transform={`rotate(${wheelAngleDeg} 160 160)`}>
                      {AMERICAN_ROULETTE_WHEEL_ORDER.map((pocketId, idx) => {
                        const a0 =
                          ((idx * sliceAngleDeg - 90 - sliceAngleDeg / 2) * Math.PI) / 180;
                        const a1 =
                          (((idx + 1) * sliceAngleDeg - 90 - sliceAngleDeg / 2) * Math.PI) / 180;
                        const rOuter = 121;
                        const rMid = 96;
                        const rInner = 68;

                        const ox0 = 160 + Math.cos(a0) * rOuter;
                        const oy0 = 160 + Math.sin(a0) * rOuter;
                        const ox1 = 160 + Math.cos(a1) * rOuter;
                        const oy1 = 160 + Math.sin(a1) * rOuter;
                        const mx0 = 160 + Math.cos(a0) * rMid;
                        const my0 = 160 + Math.sin(a0) * rMid;
                        const mx1 = 160 + Math.cos(a1) * rMid;
                        const my1 = 160 + Math.sin(a1) * rMid;
                        const ix0 = 160 + Math.cos(a0) * rInner;
                        const iy0 = 160 + Math.sin(a0) * rInner;
                        const ix1 = 160 + Math.cos(a1) * rInner;
                        const iy1 = 160 + Math.sin(a1) * rInner;

                        const pColor = getRoulettePocketColor(pocketId);
                        const outerFill =
                          pColor === 'green'
                            ? '#15803d'
                            : pColor === 'red'
                              ? '#b91c1c'
                              : '#121620';
                        const pocketWellFill =
                          pColor === 'green'
                            ? '#0f5c2b'
                            : pColor === 'red'
                              ? '#891414'
                              : '#090c12';
                        const midDeg = idx * sliceAngleDeg;

                        return (
                          <g key={pocketId}>
                            <path
                              d={`M ${ox0} ${oy0} A ${rOuter} ${rOuter} 0 0 1 ${ox1} ${oy1} L ${mx1} ${my1} A ${rMid} ${rMid} 0 0 0 ${mx0} ${my0} Z`}
                              fill={outerFill}
                              stroke="#d4af37"
                              strokeWidth="0.7"
                            />
                            <path
                              d={`M ${mx0} ${my0} A ${rMid} ${rMid} 0 0 1 ${mx1} ${my1} L ${ix1} ${iy1} A ${rInner} ${rInner} 0 0 0 ${ix0} ${iy0} Z`}
                              fill={pocketWellFill}
                            />
                            <line
                              x1={mx0 + 0.8}
                              y1={my0 + 0.8}
                              x2={ix0 + 0.8}
                              y2={iy0 + 0.8}
                              stroke="rgba(0,0,0,0.75)"
                              strokeWidth="2.1"
                            />
                            <line
                              x1={mx0}
                              y1={my0}
                              x2={ix0}
                              y2={iy0}
                              stroke="#f6dc82"
                              strokeWidth="1.45"
                            />
                            <g transform={`rotate(${midDeg} 160 160)`}>
                              <text
                                x="160"
                                y="51.5"
                                textAnchor="middle"
                                dominantBaseline="central"
                                fill="#ffffff"
                                fontSize="8.2"
                                fontWeight="900"
                                fontFamily="system-ui, sans-serif"
                              >
                                {pocketId}
                              </text>
                            </g>
                          </g>
                        );
                      })}

                      <circle
                        cx="160"
                        cy="160"
                        r="96"
                        fill="none"
                        stroke="#f6dc82"
                        strokeWidth="2.2"
                      />
                      <circle
                        cx="160"
                        cy="160"
                        r="94.5"
                        fill="none"
                        stroke="rgba(0,0,0,0.65)"
                        strokeWidth="1.2"
                      />

                      <circle
                        cx="160"
                        cy="160"
                        r="68"
                        fill="url(#rl-inner-cone-3d)"
                        stroke="#e7c667"
                        strokeWidth="3"
                      />
                      <circle
                        cx="160"
                        cy="160"
                        r="56"
                        fill="none"
                        stroke="rgba(250,204,21,0.38)"
                        strokeWidth="1.2"
                      />
                    </g>

                    {/* Fixed-light-direction Ambient Occlusion & Chandelier Specular overlay */}
                    <circle
                      cx="160"
                      cy="160"
                      r="122"
                      fill="url(#rl-pocket-ao)"
                      pointerEvents="none"
                    />
                    <circle
                      cx="160"
                      cy="160"
                      r="150"
                      fill="url(#rl-bowl-sheen)"
                      pointerEvents="none"
                    />

                    {/* Directional drop shadow cast by 3D Brass Turret onto mahogany cone */}
                    <g
                      transform={`translate(6, 10) rotate(${wheelAngleDeg} 160 160)`}
                      opacity="0.52"
                      pointerEvents="none"
                    >
                      <circle cx="160" cy="160" r="35" fill="#000000" />
                      {[0, 90, 180, 270].map((deg) => (
                        <g key={deg} transform={`rotate(${deg} 160 160)`}>
                          <line
                            x1="160"
                            y1="160"
                            x2="160"
                            y2="108"
                            stroke="#000000"
                            strokeWidth="6.5"
                            strokeLinecap="round"
                          />
                          <circle cx="160" cy="108" r="6.5" fill="#000000" />
                        </g>
                      ))}
                    </g>

                    {/* Sculpted 3D Multi-Tiered Brass Central Turret & Turned Spokes */}
                    <g transform={`rotate(${wheelAngleDeg} 160 160)`}>
                      <circle
                        cx="160"
                        cy="160"
                        r="36"
                        fill="url(#rl-brass-turret-3d)"
                        stroke="#fef08a"
                        strokeWidth="1.8"
                      />
                      <circle
                        cx="160"
                        cy="160"
                        r="26"
                        fill="none"
                        stroke="rgba(113,63,18,0.65)"
                        strokeWidth="2"
                      />

                      {[0, 90, 180, 270].map((deg) => (
                        <g key={deg} transform={`rotate(${deg} 160 160)`}>
                          <rect
                            x="157"
                            y="110"
                            width="6"
                            height="48"
                            rx="3"
                            fill="url(#rl-brass-spoke)"
                            stroke="#713f12"
                            strokeWidth="0.6"
                          />
                          <rect
                            x="155.5"
                            y="121"
                            width="9"
                            height="4"
                            rx="1.5"
                            fill="#fef08a"
                            stroke="#854d0e"
                            strokeWidth="0.5"
                          />
                          <circle
                            cx="160"
                            cy="108"
                            r="6.5"
                            fill="url(#rl-brass-turret-3d)"
                            stroke="#fef9c3"
                            strokeWidth="0.9"
                          />
                        </g>
                      ))}

                      <circle
                        cx="160"
                        cy="160"
                        r="16"
                        fill="url(#rl-brass-turret-3d)"
                        stroke="#fef9c3"
                        strokeWidth="2"
                      />
                      <circle cx="155" cy="155" r="4.5" fill="rgba(255,255,255,0.55)" />
                    </g>

                    {/* 3D Glossy Ivory Roulette Ball with Dynamic Elevation Shadow */}
                    {(() => {
                      const rad = ((ballAngleDeg - 90) * Math.PI) / 180;
                      const scaledR = ballRadiusPx * (152 / 140);
                      const bx = 160 + Math.cos(rad) * scaledR;
                      const by = 160 + Math.sin(rad) * scaledR;
                      const heightFactor = Math.max(0, Math.min(1, (ballRadiusPx - 75.5) / 49.5));
                      const shadowDx = 2.5 + heightFactor * 4.5;
                      const shadowDy = 3.0 + heightFactor * 5.5;
                      return (
                        <g>
                          <circle
                            cx={bx + shadowDx}
                            cy={by + shadowDy}
                            r={5.4 + heightFactor * 1.1}
                            fill="rgba(0,0,0,0.68)"
                          />
                          <circle
                            cx={bx}
                            cy={by}
                            r="6"
                            fill="url(#rl-ivory-ball-3d)"
                            stroke="#e2e8f0"
                            strokeWidth="0.8"
                          />
                          <circle cx={bx - 1.8} cy={by - 1.8} r="1.8" fill="#ffffff" />
                        </g>
                      );
                    })()}
                  </svg>
                </div>
              </div>
            </button>
          </div>
        </div>

        {/* ===================================================================
            DEAD-STRAIGHT HORIZONTAL MAHOGANY & CHROME WOODEN BOLSTER RAIL
            - Matches the straight front wooden board of the Roulette table
           =================================================================== */}
        <svg
          viewBox="0 0 1200 112"
          preserveAspectRatio="none"
          className="absolute bottom-0 inset-x-0 w-full h-[96px] sm:h-[104px] pointer-events-none z-10"
        >
          <defs>
            <linearGradient id="rl-mahogany-straight" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#7c361b" />
              <stop offset="28%" stopColor="#57220e" />
              <stop offset="72%" stopColor="#381407" />
              <stop offset="100%" stopColor="#1b0903" />
            </linearGradient>
            <linearGradient id="rl-chrome-straight" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#94a3b8" />
              <stop offset="25%" stopColor="#f8fafc" />
              <stop offset="50%" stopColor="#64748b" />
              <stop offset="75%" stopColor="#f8fafc" />
              <stop offset="100%" stopColor="#94a3b8" />
            </linearGradient>
          </defs>

          {/* Subtle straight drop shadow onto green baize felt */}
          <rect x="0" y="0" width="1200" height="10" fill="rgba(0,0,0,0.45)" />

          {/* Dead-straight horizontal mahogany wooden plank */}
          <rect x="0" y="8" width="1200" height="104" fill="url(#rl-mahogany-straight)" />

          {/* Crisp straight horizontal chrome top trim */}
          <rect x="0" y="6" width="1200" height="4.5" fill="url(#rl-chrome-straight)" />

          {/* Subtle straight wood specular highlight strip */}
          <rect x="0" y="16" width="1200" height="5" fill="rgba(255,215,180,0.18)" />
        </svg>

        {/* Bottom-left live clock indicator (original position) */}
        <div className="absolute bottom-3 left-4 z-20 flex items-center gap-1.5 text-white/85 text-xs font-bold tracking-wider pointer-events-none">
          <span className="inline-flex items-center justify-center w-4 h-4 rounded-full border border-white/60 text-[10px]">
            🕒
          </span>
          <span className="tabular-nums">{clockText}</span>
        </div>

        {/* ===================================================================
            CENTER RAIL GLOSSY CIRCULAR BUTTONS: QUICK SPIN | SPIN | CLEAR BETS
            (Exact original design & position)
           =================================================================== */}
        <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 px-4 py-1.5 rounded-full bg-black/75 border border-white/20 shadow-[0_10px_24px_rgba(0,0,0,0.9)]">
          {/* QUICK SPIN */}
          <button
            type="button"
            onClick={() => executeSpin(true)}
            disabled={isSpinning}
            className="group relative flex flex-col items-center cursor-pointer disabled:opacity-45 transition-transform active:scale-95"
          >
            <div
              className="w-[56px] h-[56px] sm:w-[62px] sm:h-[62px] rounded-full border-[2.5px] border-white flex items-center justify-center shadow-[0_6px_14px_rgba(0,0,0,0.85)] group-hover:brightness-110"
              style={{
                background:
                  'radial-gradient(circle at 35% 28%, #67e8f9 0%, #0284c7 62%, #0c4a6e 100%)',
              }}
            >
              <svg className="w-7 h-7 text-white drop-shadow" viewBox="0 0 24 24" fill="none">
                <path
                  d="M13 5l7 7-7 7M5 5l7 7-7 7"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <span className="-mt-2 px-1.5 py-0.5 rounded bg-[#090d14] border border-white/35 text-[9px] font-black tracking-wider text-white shadow">
              QUICK SPIN
            </span>
          </button>

          {/* SPIN */}
          <button
            type="button"
            data-casino-spin-roulette-btn="true"
            onClick={() => executeSpin(false)}
            disabled={isSpinning}
            className="group relative flex flex-col items-center cursor-pointer disabled:opacity-45 transition-transform active:scale-95"
          >
            <div
              className="w-[64px] h-[64px] sm:w-[70px] sm:h-[70px] rounded-full border-[3px] border-white flex items-center justify-center shadow-[0_6px_18px_rgba(0,0,0,0.85)] group-hover:brightness-110"
              style={{
                background:
                  'radial-gradient(circle at 35% 28%, #a3e635 0%, #22c55e 58%, #15803d 100%)',
              }}
            >
              <svg
                className={`w-8 h-8 text-white drop-shadow ${isSpinning ? 'animate-spin' : ''}`}
                viewBox="0 0 32 32"
                fill="none"
              >
                <circle cx="16" cy="16" r="11" stroke="white" strokeWidth="2.5" />
                <circle cx="16" cy="16" r="4" fill="white" />
                <path d="M16 5v7M16 20v7M5 16h7M20 16h7" stroke="white" strokeWidth="2.2" />
              </svg>
            </div>
            <span className="-mt-2 px-3 py-0.5 rounded bg-[#090d14] border border-white/35 text-[10px] font-black tracking-wider text-white shadow">
              SPIN
            </span>
          </button>

          {/* CLEAR BETS / REBET */}
          <button
            type="button"
            onClick={totalStakedCerbuck > 0 ? handleClearBets : handleRebet}
            disabled={isSpinning}
            className="group relative flex flex-col items-center cursor-pointer disabled:opacity-45 transition-transform active:scale-95"
          >
            <div
              className="w-[56px] h-[56px] sm:w-[62px] sm:h-[62px] rounded-full border-[2.5px] border-white flex items-center justify-center shadow-[0_6px_14px_rgba(0,0,0,0.85)] group-hover:brightness-110"
              style={{
                background:
                  'radial-gradient(circle at 35% 28%, #67e8f9 0%, #0284c7 62%, #0c4a6e 100%)',
              }}
            >
              <svg className="w-7 h-7 text-white drop-shadow" viewBox="0 0 32 32" fill="none">
                <circle
                  cx="16"
                  cy="16"
                  r="10"
                  stroke="white"
                  strokeWidth="2.5"
                  strokeDasharray="4 2"
                />
                <path
                  d="M12 12l8 8M20 12l-8 8"
                  stroke="white"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              </svg>
            </div>
            <span className="-mt-2 px-1.5 py-0.5 rounded bg-[#090d14] border border-white/35 text-[9px] font-black tracking-wider text-white shadow">
              {totalStakedCerbuck > 0 ? 'CLEAR BETS' : 'REBET'}
            </span>
          </button>
        </div>

        {/* ===================================================================
            BOTTOM-RIGHT INTERACTIVE RAIL FRAME (RECESSED CHROME & MAHOGANY)
            - Replaces static decorative right rail tray with interactive controls
           =================================================================== */}
        <div
          className="hidden md:flex absolute bottom-[34px] sm:bottom-[38px] right-4 z-30 items-center gap-1 px-2 py-1 rounded-xl border-2 border-[#cbd5e1]/75 transition-all hover:border-[#fde047]/90"
          style={{
            background:
              'linear-gradient(180deg, rgba(24,14,9,0.92) 0%, rgba(12,17,26,0.94) 100%)',
            boxShadow:
              'inset 0 2px 8px rgba(0,0,0,0.85), 0 4px 14px rgba(0,0,0,0.65)',
          }}
        >
          <button
            type="button"
            onClick={handleUndoChip}
            disabled={isSpinning || betHistoryStack.length === 0}
            className="px-2 py-1 rounded-lg border border-white/20 bg-white/5 hover:bg-white/15 hover:border-[#fde047]/80 disabled:opacity-35 text-[10px] font-black tracking-wider text-slate-100 transition cursor-pointer active:scale-95"
            title="Undo Last Chip"
          >
            ↶ UNDO
          </button>
          <button
            type="button"
            onClick={handleDoubleAllBets}
            disabled={isSpinning || totalStakedCerbuck <= 0}
            className="px-2 py-1 rounded-lg border border-amber-300/40 bg-amber-500/15 hover:bg-amber-500/30 hover:border-[#fde047] disabled:opacity-35 text-[10px] font-black tracking-wider text-[#fde047] transition cursor-pointer active:scale-95"
            title="Double All Active Bets (2×)"
          >
            2×
          </button>
          <button
            type="button"
            onClick={handleRebet}
            disabled={isSpinning}
            className="px-2 py-1 rounded-lg border border-emerald-400/35 bg-emerald-500/15 hover:bg-emerald-500/30 hover:border-emerald-300 disabled:opacity-35 text-[10px] font-black tracking-wider text-emerald-200 transition cursor-pointer active:scale-95"
            title="Rebet Previous Round"
          >
            ↻ REBET
          </button>
          <button
            type="button"
            disabled={isSpinning}
            onClick={() => placeChipOnSpot(buildRouletteStraightSpot(lastPocket))}
            className="px-2 py-1 rounded-lg border border-white/30 hover:border-[#fde047] disabled:opacity-40 text-[10px] font-black tabular-nums text-white transition cursor-pointer active:scale-95 flex items-center gap-1"
            style={{
              background:
                getRoulettePocketColor(lastPocket) === 'green'
                  ? '#15803d'
                  : getRoulettePocketColor(lastPocket) === 'red'
                    ? '#b91c1c'
                    : '#111827',
            }}
            title={`Quick Bet ${selectedChip} CB on Last Pocket #${lastPocket}`}
          >
            <span className="text-[9px] text-white/80">HOT</span>
            <span>#{lastPocket}</span>
          </button>
        </div>

        {/* ===================================================================
            PAYTABLE & RULES POPOVER MODAL
           =================================================================== */}
        {showPaytableModal && (
          <div
            className="absolute inset-0 z-40 bg-black/75 flex items-center justify-center p-4"
            onClick={() => setShowPaytableModal(false)}
          >
            <div
              className="w-full max-w-md rounded-2xl bg-[#0f172a] border-2 border-[#e5c56b]/70 p-5 text-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-white/15 pb-2.5 mb-3">
                <h3 className="text-sm font-black tracking-widest uppercase text-[#fde047]">
                  AMERICAN ROULETTE PAYOUTS & LIMITS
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
                  <span>Straight Up (Single Number / 0 / 00):</span>
                  <span className="font-black text-amber-300">35 TO 1 (36x Return)</span>
                </li>
                <li className="flex justify-between">
                  <span>French Call Bets (Voisins / Tiers / Orphelins):</span>
                  <span className="font-black text-amber-300">35 TO 1 per covered number</span>
                </li>
                <li className="flex justify-between">
                  <span>Dozens (1st 12, 2nd 12, 3rd 12):</span>
                  <span className="font-black text-emerald-300">2 TO 1 (3x Return)</span>
                </li>
                <li className="flex justify-between">
                  <span>Columns (2:1):</span>
                  <span className="font-black text-emerald-300">2 TO 1 (3x Return)</span>
                </li>
                <li className="flex justify-between">
                  <span>Red / Black · Odd / Even · 1-18 / 19-36:</span>
                  <span className="font-black text-sky-300">1 TO 1 (2x Return)</span>
                </li>
                <li className="flex justify-between">
                  <span>Table Limits:</span>
                  <span className="font-bold text-white">1 CB Min · 5,000 CB Max</span>
                </li>
              </ul>
            </div>
          </div>
        )}

        {/* Exit Confirmation Overlay (Prevents accidental loss during active spin or staged bets) */}
        {showExitConfirm && (
          <div
            role="alertdialog"
            aria-modal="true"
            aria-label="Confirm leaving Roulette table"
            className="absolute inset-0 z-40 bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-4"
            onClick={() => setShowExitConfirm(false)}
          >
            <div
              className="w-full max-w-sm rounded-2xl bg-[#0b1f14] border-2 border-[#e5c56b] p-5 text-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="text-[11px] font-black tracking-[0.2em] uppercase text-[#ecd280]/85 mb-1">
                {isSpinning ? 'SPIN IN PROGRESS' : 'ACTIVE TABLE BET'}
              </div>
              <h3 className="text-base font-black tracking-wide text-white mb-2">
                {isSpinning ? 'Wheel is Still Spinning' : 'Leave Roulette Table?'}
              </h3>
              <p className="text-xs text-slate-200/90 leading-relaxed mb-4">
                {isSpinning
                  ? `Your ${activeSpinStake} CB spin is underway. Stay to watch the ball land, or settle the result automatically before exiting.`
                  : `You currently have ${totalStakedCerbuck} CB in chips placed on the table (not spun yet). Are you sure you want to leave?`}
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
                  {isSpinning ? 'Keep Watching' : 'Keep Betting'}
                </button>
                <button
                  type="button"
                  onClick={handleConfirmExitTable}
                  className="px-3.5 py-2 rounded-lg bg-rose-900/80 hover:bg-rose-700 border border-rose-400/50 text-rose-100 text-xs font-bold tracking-wider uppercase cursor-pointer transition"
                >
                  {isSpinning ? 'Settle & Exit' : 'Exit Table'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* =====================================================================
          ORIGINAL SLEEK DARK BOTTOM HUD BAR (UTILITIES | BALANCE / BET / WIN | 5 CHIPS)
         ===================================================================== */}
      <div
        className="relative z-30 w-full h-[54px] px-3 sm:px-5 flex items-center justify-between border-t-2 border-[#475569]"
        style={{
          background: 'linear-gradient(180deg, #1e2430 0%, #0d1017 55%, #06080c 100%)',
        }}
      >
        {/* Left cluster: Utility buttons */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSoundMuted((prev) => !prev)}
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
            title="Roulette Payouts & Rules"
          >
            ?
          </button>
          <button
            type="button"
            onClick={handleUndoChip}
            disabled={isSpinning || betHistoryStack.length === 0}
            className="w-8 h-8 rounded-full bg-[#1e293b] hover:bg-[#334155] disabled:opacity-40 border border-slate-400/60 flex items-center justify-center text-slate-200 text-xs font-black shadow cursor-pointer"
            title="Undo Last Chip"
          >
            ↶
          </button>
          <button
            type="button"
            onClick={handleDoubleAllBets}
            disabled={isSpinning || totalStakedCerbuck <= 0}
            className="w-8 h-8 rounded-full bg-[#1e293b] hover:bg-[#334155] disabled:opacity-40 border border-amber-400/60 flex items-center justify-center text-amber-300 text-[11px] font-black shadow cursor-pointer"
            title="Double All Active Bets (2x)"
          >
            2x
          </button>
          <button
            type="button"
            onClick={handleRebet}
            disabled={isSpinning}
            className="w-8 h-8 rounded-full bg-[#1e293b] hover:bg-[#334155] disabled:opacity-40 border border-slate-400/60 flex items-center justify-center text-slate-200 text-xs font-black shadow cursor-pointer"
            title="Rebet Previous Round"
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
              {totalStakedCerbuck.toFixed(2)} CB
            </span>
          </div>
          <div>
            <span className="text-slate-300 mr-1.5">WIN:</span>
            <span className="text-[#22c55e] font-black tabular-nums">
              {lastWinCerbuck.toFixed(2)} CB
            </span>
          </div>
        </div>

        {/* Right cluster: Original 5-chip 3D casino chip selector (1, 5, 25, 100, 500) */}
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
                }}
                className={`relative flex flex-col items-center cursor-pointer transition-transform ${
                  isSel ? '-translate-y-2 scale-110' : 'hover:-translate-y-1 opacity-90'
                }`}
                title={`Select ${chip.denom} CerBucks Chip`}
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
