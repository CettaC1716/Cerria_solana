import React, { useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from '../game/audio';
import {
  CasinoCloseBadgeSvg,
  CasinoCoinCrestSvg,
  CasinoCrownCrestSvg,
  CasinoTrophyCrestSvg,
} from './CasinoArcadeArtwork';
import type { ArcadeSlotEvaluation } from '../game/cerriaArcadeSlots';
import {
  CASINO_SLOT_VARIANT_META,
  type CasinoSlotGameVariant,
} from '../game/cerriaGrandCasinoRules';
import type { PlayerLevelProgress } from '../game/cerriaCafeRules';
import { CasinoBlackjackInteractivePanel } from './CasinoBlackjackInteractivePanel';
import { CasinoRouletteInteractivePanel } from './CasinoRouletteInteractivePanel';
import { CasinoSlotMachinesPanel } from './CasinoSlotMachinesPanel';
import { CasinoWinBanner, type CasinoWinBannerPayload } from './CasinoWinBanner';

export type CasinoTab = 'slots' | 'roulette' | 'blackjack' | 'cashier' | 'bar';

export interface GrandCasinoModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: CasinoTab;
  slotVariant?: CasinoSlotGameVariant;
  cerbuckBalance: number;
  levelProgress: PlayerLevelProgress;
  onDebitStake: (stakeCerbuck: number) => { ok: boolean; message: string };
  onSettleSlots: (evaluation: ArcadeSlotEvaluation) => void;
  onSettleTableGame: (payoutCerbuck: number, xpGained: number, announceHeadline?: string) => void;
  onOrderLoungeDrink?: (
    drinkName: string,
    costCerbuck: number,
    xpReward: number,
  ) => { ok: boolean; message: string };
}

const LOUNGE_BAR_MENU: ReadonlyArray<{
  id: string;
  name: string;
  subtitle: string;
  costCerbuck: number;
  xpReward: number;
  glassFill: string;
  garnishFill: string;
}> = [
  {
    id: 'espresso_martini',
    name: 'Vintage Espresso Martini',
    subtitle: 'Single-origin roast shaken with Madagascar vanilla cream',
    costCerbuck: 15,
    xpReward: 24,
    glassFill: '#92400e',
    garnishFill: '#fde68a',
  },
  {
    id: 'monte_carlo_spritz',
    name: 'Monte Carlo Gold Spritz',
    subtitle: 'Sparkling blood-orange aperitif garnished with gold citrus',
    costCerbuck: 25,
    xpReward: 40,
    glassFill: '#f97316',
    garnishFill: '#fec83e',
  },
  {
    id: 'velvet_negroni_zero',
    name: 'Velvet Negroni Reserve',
    subtitle: 'Botanical cedar & hibiscus infusion over crystal sphere ice',
    costCerbuck: 35,
    xpReward: 58,
    glassFill: '#e11d48',
    garnishFill: '#fda4af',
  },
  {
    id: 'royal_champagne_flute',
    name: 'Salon Privé Grand Brut',
    subtitle: 'Chilled Grand Cru flute for high-roller celebrations',
    costCerbuck: 50,
    xpReward: 90,
    glassFill: '#facc15',
    garnishFill: '#b8ff3c',
  },
];

const LoungeCocktailSvg: React.FC<{ glassFill: string; garnishFill: string }> = ({
  glassFill,
  garnishFill,
}) => (
  <svg viewBox="0 0 48 48" className="w-10 h-10 shrink-0" aria-hidden="true">
    <polygon
      points="9,12 39,12 24,27"
      fill={glassFill}
      stroke="#14161d"
      strokeWidth="2.8"
      strokeLinejoin="round"
    />
    <line x1="24" y1="27" x2="24" y2="41" stroke="#14161d" strokeWidth="3" strokeLinecap="round" />
    <line x1="15" y1="41" x2="33" y2="41" stroke="#14161d" strokeWidth="3.2" strokeLinecap="round" />
    <circle cx="35" cy="12" r="5" fill={garnishFill} stroke="#14161d" strokeWidth="2.2" />
    <line x1="21" y1="15" x2="14" y2="6" stroke="#14161d" strokeWidth="2.4" strokeLinecap="round" />
  </svg>
);

export const GrandCasinoModal: React.FC<GrandCasinoModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'slots',
  slotVariant = 'lucky_draw',
  cerbuckBalance,
  levelProgress,
  onDebitStake,
  onSettleSlots,
  onSettleTableGame,
  onOrderLoungeDrink,
}) => {
  // Strictly single station/game per modal open (no cross-game navigation tabs)
  const activeStation: CasinoTab = initialTab;
  const activeSlotMeta = CASINO_SLOT_VARIANT_META[slotVariant];

  // Table stations open directly into the full 3D perspective board popup over the camera-focused 3D table
  const [tableViewMode, setTableViewMode] = useState<'side' | 'focus'>('focus');

  // Shared Grand Casino top Win Banner (brief animated celebration that never lingers after round end)
  const [winBanner, setWinBanner] = useState<CasinoWinBannerPayload | null>(null);
  const winBannerIdRef = useRef<number>(0);
  const closeGuardRef = useRef<(() => void) | null>(null);

  const handleRegisterCloseGuard = useCallback((handler: (() => void) | null) => {
    closeGuardRef.current = handler;
  }, []);

  const handleGuardedClose = useCallback(() => {
    if (closeGuardRef.current) {
      closeGuardRef.current();
      return;
    }
    soundEngine.playUiCancel();
    onClose();
  }, [onClose]);

  const handleShowWinBanner = useCallback(
    (payload: Omit<CasinoWinBannerPayload, 'id'>) => {
      if (payload.payoutCerbuck <= 0) return;
      winBannerIdRef.current += 1;
      setWinBanner({ ...payload, id: winBannerIdRef.current });
    },
    [],
  );

  const handleClearWinBanner = useCallback(() => {
    setWinBanner(null);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setTableViewMode('focus');
    } else {
      setWinBanner(null);
      closeGuardRef.current = null;
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    setWinBanner(null);
    closeGuardRef.current = null;
  }, [activeStation, slotVariant]);

  // Cashier & Lounge Bar feedback
  const [cashierStatusMsg, setCashierStatusMsg] = useState<string>(
    'SALON PRIVÉ VAULT · TABLE CHIPS & 3D ROYALE SLOTS IN CerBucks',
  );
  const [barStatusMsg, setBarStatusMsg] = useState<string>(
    'SELECT A SIGNATURE COCKTAIL TO ORDER & EARN BONUS XP',
  );

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        handleGuardedClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, handleGuardedClose]);

  if (!isOpen) return null;

  const headerConfig = (() => {
    switch (activeStation) {
      case 'slots':
        return {
          subtitle: '3D Slot Arcade',
          title: activeSlotMeta.title,
        };
      case 'roulette':
        return {
          subtitle: 'American Dual-Zero',
          title: 'ROULETTE TABLE',
        };
      case 'blackjack':
        return {
          subtitle: '6-Deck Salon Privé',
          title: 'BLACKJACK 21',
        };
      case 'cashier':
        return {
          subtitle: 'Salon Privé Vault',
          title: 'CASHIER CAGE',
        };
      case 'bar':
        return {
          subtitle: 'Signature Cocktails',
          title: 'LOUNGE BAR',
        };
    }
  })();

  const handleCashierVipComplimentaryVoucher = () => {
    const voucherKey = `bb_casino_daily_voucher_v1:${new Date().toISOString().slice(0, 10)}`;
    try {
      if (window.localStorage.getItem(voucherKey) === '1') {
        soundEngine.playHit();
        setCashierStatusMsg('DAILY COMPLIMENTARY HIGH-ROLLER VOUCHER ALREADY CLAIMED TODAY');
        return;
      }
      window.localStorage.setItem(voucherKey, '1');
    } catch {
      // ignore storage errors
    }
    const bonusCerbuck = 25 + Math.min(50, levelProgress.level * 5);
    soundEngine.playCasinoJackpotFanfare(false);
    onSettleTableGame(bonusCerbuck, 15);
    handleShowWinBanner({
      tier: 'standard',
      title: 'VIP VOUCHER!',
      subtitle: 'Salon Privé Vault',
      payoutCerbuck: bonusCerbuck,
    });
    setCashierStatusMsg(`ISSUED +${bonusCerbuck} CerBucks COMPLIMENTARY VIP VOUCHER!`);
  };

  const handleOrderDrink = (drink: (typeof LOUNGE_BAR_MENU)[number]) => {
    if (onOrderLoungeDrink) {
      const res = onOrderLoungeDrink(drink.name, drink.costCerbuck, drink.xpReward);
      if (!res.ok) {
        soundEngine.playHit();
        setBarStatusMsg(res.message.toUpperCase());
        return;
      }
      soundEngine.playOrderBell();
      setBarStatusMsg(res.message.toUpperCase());
      return;
    }
    const debit = onDebitStake(drink.costCerbuck);
    if (!debit.ok) {
      soundEngine.playHit();
      setBarStatusMsg(debit.message.toUpperCase());
      return;
    }
    soundEngine.playOrderBell();
    onSettleTableGame(0, drink.xpReward);
    setBarStatusMsg(`SERVED ${drink.name.toUpperCase()} · +${drink.xpReward} XP!`);
  };

  // Floating 3D Perspective Grand Royale Slot Cabinet stage over live camera-focused 3D slot cabinet
  if (activeStation === 'slots') {
    return (
      <>
        <div
          data-grand-casino-modal="true"
          data-casino-active-station={activeStation}
          role="dialog"
          aria-modal="true"
          aria-label={headerConfig.title}
          className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 select-none pointer-events-auto overflow-y-auto"
        >
          <div
            aria-hidden="true"
            className="fixed inset-0 pointer-events-none bg-black/40 transition-opacity duration-300"
          />
          <div
            className="casino-board-popup-enter relative z-10 w-full max-w-[1160px] my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <CasinoSlotMachinesPanel
              variant={slotVariant}
              isActive={isOpen && activeStation === 'slots'}
              cerbuckBalance={cerbuckBalance}
              onClose={onClose}
              onDebitCerbuck={onDebitStake}
              onSettleCerbuck={onSettleTableGame}
              onSettleClassicEvaluation={onSettleSlots}
              onShowWinBanner={handleShowWinBanner}
              onClearWinBanner={handleClearWinBanner}
            />
          </div>
        </div>
        <CasinoWinBanner banner={winBanner} onDismiss={handleClearWinBanner} />
      </>
    );
  }

  if (activeStation === 'roulette') {
    const isFocus = tableViewMode === 'focus';
    return (
      <>
        <div
          data-grand-casino-modal="true"
          data-casino-active-station={activeStation}
          role="dialog"
          aria-modal={isFocus ? 'true' : 'false'}
          aria-label={headerConfig.title}
          className={
            isFocus
              ? 'fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 select-none pointer-events-auto overflow-y-auto overflow-x-hidden'
              : 'fixed inset-0 z-50 flex items-center justify-end p-3 sm:p-5 select-none pointer-events-none overflow-hidden'
          }
        >
          {isFocus && (
            <div
              aria-hidden="true"
              className="fixed inset-0 pointer-events-none bg-black/38 transition-opacity duration-300"
            />
          )}
          <div
            className={
              isFocus
                ? 'casino-board-popup-enter relative z-10 w-full max-w-[1240px] my-auto pointer-events-auto'
                : 'relative z-10 w-full max-w-[398px] max-h-[calc(100vh-28px)] my-auto pointer-events-auto'
            }
            onClick={(e) => e.stopPropagation()}
          >
            <CasinoRouletteInteractivePanel
              isActive={isOpen && activeStation === 'roulette'}
              cerbuckBalance={cerbuckBalance}
              viewMode={tableViewMode}
              onViewModeChange={setTableViewMode}
              onClose={onClose}
              onRegisterCloseGuard={handleRegisterCloseGuard}
              onDebitStake={onDebitStake}
              onSettleTableGame={onSettleTableGame}
              onShowWinBanner={handleShowWinBanner}
              onClearWinBanner={handleClearWinBanner}
            />
          </div>
        </div>
        <CasinoWinBanner banner={winBanner} onDismiss={handleClearWinBanner} />
      </>
    );
  }

  if (activeStation === 'blackjack') {
    const isFocus = tableViewMode === 'focus';
    return (
      <>
        <div
          data-grand-casino-modal="true"
          data-casino-active-station={activeStation}
          role="dialog"
          aria-modal={isFocus ? 'true' : 'false'}
          aria-label={headerConfig.title}
          className={
            isFocus
              ? 'fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 select-none pointer-events-auto overflow-y-auto overflow-x-hidden'
              : 'fixed inset-0 z-50 flex items-center justify-end p-3 sm:p-5 select-none pointer-events-none overflow-hidden'
          }
        >
          {isFocus && (
            <div
              aria-hidden="true"
              className="fixed inset-0 pointer-events-none bg-black/38 transition-opacity duration-300"
            />
          )}
          <div
            className={
              isFocus
                ? 'casino-board-popup-enter relative z-10 w-full max-w-[1240px] my-auto pointer-events-auto'
                : 'relative z-10 w-full max-w-[398px] max-h-[calc(100vh-28px)] my-auto pointer-events-auto'
            }
            onClick={(e) => e.stopPropagation()}
          >
            <CasinoBlackjackInteractivePanel
              isActive={isOpen && activeStation === 'blackjack'}
              cerbuckBalance={cerbuckBalance}
              viewMode={tableViewMode}
              onViewModeChange={setTableViewMode}
              onClose={onClose}
              onRegisterCloseGuard={handleRegisterCloseGuard}
              onDebitStake={onDebitStake}
              onSettleTableGame={onSettleTableGame}
              onShowWinBanner={handleShowWinBanner}
              onClearWinBanner={handleClearWinBanner}
            />
          </div>
        </div>
        <CasinoWinBanner banner={winBanner} onDismiss={handleClearWinBanner} />
      </>
    );
  }

  // Cashier & Lounge Bar: cohesive right-docked Art Deco Emerald & Gold non-blocking side panels
  return (
    <>
      <div
        data-grand-casino-modal="true"
        data-casino-active-station={activeStation}
        role="dialog"
        aria-modal="false"
        aria-label={headerConfig.title}
        className="fixed inset-0 z-50 flex items-center justify-end p-3 sm:p-5 select-none pointer-events-none overflow-hidden"
      >
      <div
        className="relative z-10 w-full max-w-[412px] max-h-[calc(100vh-28px)] flex flex-col rounded-2xl casino-artdeco-panel text-white overflow-hidden pointer-events-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Art Deco Emerald & Gold Sunburst Header */}
        <div className="casino-artdeco-sunburst flex items-center justify-between gap-2 px-4 py-3.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full casino-artdeco-well flex items-center justify-center shrink-0">
              {activeStation === 'cashier' ? (
                <CasinoCrownCrestSvg className="w-5 h-5 shrink-0" />
              ) : (
                <CasinoCoinCrestSvg className="w-5 h-5 shrink-0" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="font-cinzel text-sm font-bold uppercase tracking-[0.12em] text-[#f4d782] truncate">
                {headerConfig.title}
              </h2>
              <p className="text-[11px] text-[#a7c4b7] truncate">{headerConfig.subtitle}</p>
            </div>
          </div>

          <button
            type="button"
            data-grand-casino-close-btn="true"
            onClick={() => {
              soundEngine.playUiCancel();
              onClose();
            }}
            aria-label="Exit Grand Casino Modal"
            className="w-8 h-8 rounded-full bg-black/40 hover:bg-black/65 border border-[#c9a84c]/40 text-[#f4d782] active:scale-95 transition-all flex items-center justify-center cursor-pointer shrink-0"
          >
            <CasinoCloseBadgeSvg className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Account Strip */}
        <div className="px-4 py-2 bg-black/25 border-b border-[#c9a84c]/20 flex items-center justify-between text-xs font-mono-tabular shrink-0">
          <div className="flex items-center gap-1.5 text-[#f4d782] font-bold">
            <CasinoCoinCrestSvg className="w-4 h-4 shrink-0" />
            <span>{cerbuckBalance.toLocaleString()} CerBucks</span>
          </div>
          <div className="flex items-center gap-1.5 text-emerald-300 font-bold">
            <CasinoTrophyCrestSvg className="w-3.5 h-3.5 shrink-0" />
            <span>LV.{levelProgress.level}</span>
          </div>
        </div>

        {/* Single-Station Body Content */}
        <div className="p-4 overflow-y-auto no-scrollbar space-y-3.5">
          {activeStation === 'cashier' && (
            <>
              <div className="p-3.5 rounded-xl casino-artdeco-well space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="p-2.5 rounded-lg bg-black/35 border border-[#c9a84c]/20">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9dbab0]">
                      TABLE CHIPS
                    </div>
                    <div className="text-base font-extrabold font-mono-tabular text-[#f4d782] mt-0.5">
                      {cerbuckBalance.toLocaleString()}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-black/35 border border-emerald-400/25">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300/85">
                      SLOT CREDITS
                    </div>
                    <div className="text-base font-extrabold font-mono-tabular text-emerald-300 mt-0.5">
                      {cerbuckBalance.toLocaleString()}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  data-casino-cashier-voucher-btn="true"
                  onClick={handleCashierVipComplimentaryVoucher}
                  className="w-full px-4 py-2.5 rounded-lg casino-artdeco-cta-gold font-bold text-xs uppercase tracking-[0.1em] cursor-pointer transition-all"
                >
                  CLAIM DAILY VIP VOUCHER (+CerBucks)
                </button>
              </div>

              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#c9a84c] mb-2">
                  HOUSE DENOMINATIONS
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { chip: '1–5 CB', tier: 'SAPPHIRE', accent: 'text-sky-300' },
                    { chip: '10–25 CB', tier: 'EMERALD', accent: 'text-emerald-300' },
                    { chip: '50–100 CB', tier: 'RUBY VIP', accent: 'text-rose-300' },
                    { chip: '250+ CB', tier: 'ROYALE', accent: 'text-[#f4d782]' },
                  ].map((c) => (
                    <div
                      key={c.tier}
                      className="px-3 py-2 rounded-lg casino-artdeco-well flex items-center justify-between"
                    >
                      <span className={`text-[10px] font-bold tracking-wider uppercase ${c.accent}`}>
                        {c.tier}
                      </span>
                      <span className="text-xs font-extrabold font-mono-tabular text-white">
                        {c.chip}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="px-3 py-2 rounded-lg bg-black/40 border border-[#c9a84c]/25 text-[#f4d782] text-center text-[11px] font-semibold uppercase tracking-wide">
                {cashierStatusMsg}
              </div>
            </>
          )}

          {activeStation === 'bar' && (
            <>
              <div className="space-y-2.5">
                {LOUNGE_BAR_MENU.map((drink) => (
                  <div
                    key={drink.id}
                    className="flex flex-col gap-2.5 p-3 rounded-xl casino-artdeco-well hover:border-[#c9a84c]/45 transition-colors"
                  >
                    <div className="flex items-start gap-2.5">
                      <div className="w-10 h-10 rounded-lg bg-black/35 border border-[#c9a84c]/25 flex items-center justify-center shrink-0">
                        <LoungeCocktailSvg
                          glassFill={drink.glassFill}
                          garnishFill={drink.garnishFill}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold uppercase text-[#f4d782] leading-snug">
                          {drink.name}
                        </div>
                        <div className="text-[11px] text-[#b4cdc2] mt-0.5 leading-snug">
                          {drink.subtitle}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-[#c9a84c]/15">
                      <span className="text-[11px] font-bold font-mono-tabular text-emerald-300">
                        +{drink.xpReward} XP
                      </span>
                      <button
                        type="button"
                        onClick={() => handleOrderDrink(drink)}
                        className="px-3.5 py-1.5 rounded-lg casino-artdeco-cta-gold font-bold text-[11px] uppercase tracking-wider cursor-pointer transition-all"
                      >
                        ORDER · {drink.costCerbuck} CB
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="px-3 py-2 rounded-lg bg-black/40 border border-[#c9a84c]/25 text-[#f4d782] text-center text-[11px] font-semibold uppercase tracking-wide">
                {barStatusMsg}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
    <CasinoWinBanner banner={winBanner} onDismiss={handleClearWinBanner} />
    </>
  );
};


