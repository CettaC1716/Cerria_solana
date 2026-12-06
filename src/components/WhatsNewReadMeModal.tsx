import React, { useEffect } from 'react';
import { ArrowUpRight, Navigation, Sparkles, X, Zap } from 'lucide-react';
import { soundEngine } from '../game/audio';

export interface WhatsNewReadMeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStartCommercialTour: () => void;
  onOpenTokenCheck: () => void;
  onOpenDexKiosk: () => void;
}

export const WhatsNewReadMeModal: React.FC<WhatsNewReadMeModalProps> = ({
  isOpen,
  onClose,
  onStartCommercialTour,
  onOpenTokenCheck,
  onOpenDexKiosk,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        soundEngine.playUiClick();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="whats-new-readme-title"
      data-whats-new-readme-modal="true"
      onClick={() => {
        soundEngine.playUiClick();
        onClose();
      }}
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/55 backdrop-blur-sm p-4 sm:p-6 pointer-events-auto select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[720px] max-h-[88vh] flex flex-col overflow-hidden rounded-[24px] bg-[#FAF6F0] text-[#1F1A17] border border-[#E5DDD1] shadow-[0_24px_64px_rgba(15,12,10,0.34)]"
      >
        {/* Header */}
        <div className="px-6 pt-6 pb-5 sm:px-8 sm:pt-7 sm:pb-6 border-b border-[#E8DFD3] flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[12px] font-semibold text-[#7A6B5D]">
              <span>Cerria Guide &amp; Update Notes</span>
              <span aria-hidden="true">·</span>
              <span>CoinGecko × Solana</span>
            </div>
            <h2
              id="whats-new-readme-title"
              className="mt-1.5 text-[24px] sm:text-[26px] font-extrabold tracking-tight text-[#1F1A17] leading-tight"
            >
              What&apos;s New in Cerria
            </h2>
            <p className="mt-2 text-[14px] leading-relaxed text-[#574C43] max-w-[58ch]">
              Cerria is an open 3D coastal city for socializing, working city jobs, owning
              apartments and storefronts, and trading on-chain—now live with real-time Multiplayer,
              CoinGecko market data, and Solana commerce.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close Read Me"
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
            className="w-10 h-10 rounded-full flex items-center justify-center text-[#574C43] hover:text-[#1F1A17] hover:bg-[#EFE7DC] transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F1A17]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Numbered Editorial Feature Breakdown */}
        <div className="px-6 sm:px-8 overflow-y-auto divide-y divide-[#E8DFD3]">
          {/* 01. Live Multiplayer & Social City */}
          <section className="py-5">
            <h3 className="text-[15px] font-bold text-[#1F1A17]">
              01. Live Multiplayer &amp; Social City
            </h3>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#574C43]">
              Cerria is now multiplayer in real time. Meet other citizens across West Plaza,
              Central Plaza, Glasshouse Cafe, Beach Club, Kai Harbor, Grand Casino, and the
              Residences—chat publicly or via whisper, add friends, trigger paired poses and dances,
              ride electric scooters together as a passenger, and visit public player apartments.
            </p>
          </section>

          {/* 02. Commercial Shop Lots */}
          <section className="py-5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div className="min-w-0 flex-1">
              <h3 className="text-[15px] font-bold text-[#1F1A17]">
                02. Commercial Shop Lots
              </h3>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#574C43]">
                Rent open 20×20m street-front lots on North West Avenue directly from their sidewalk
                kiosks, then purchase a 3D Shop Building—Glass Corner, Canopy Storefront, or Brick
                Block—at Hana&apos;s West Plaza Commercial Hub, priced live in SOL via CoinGecko.
                Lots N-01 (CoinGecko) and N-02 (Solana) showcase custom rooftop billboards and live
                price tickers.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onStartCommercialTour();
              }}
              className="self-start px-4 py-2 rounded-full bg-[#1F1A17] text-[#FAF6F0] hover:bg-[#342C27] text-[12.5px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F1A17] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF6F0]"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>Start Tour</span>
            </button>
          </section>

          {/* 03. 3-Second Token Check */}
          <section className="py-5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div className="min-w-0 flex-1">
              <h3 className="text-[15px] font-bold text-[#1F1A17]">
                03. 3-Second Token Check
              </h3>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#574C43]">
                Open Token Check on your Cerria Smartphone to inspect any Solana token before
                swapping—checking live CoinGecko USD pricing, 24h movement, on-chain pool liquidity,
                and safety signals in seconds.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onOpenTokenCheck();
              }}
              className="self-start px-4 py-2 rounded-full bg-white text-[#1F1A17] border border-[#D8CEC0] hover:bg-[#F3ECE2] text-[12.5px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F1A17]"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#4D7C0F]" />
              <span>Open App</span>
            </button>
          </section>

          {/* 04. City Kiosks: Fast Travel + Live DEX */}
          <section className="py-5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div className="min-w-0 flex-1">
              <h3 className="text-[15px] font-bold text-[#1F1A17]">
                04. City Kiosks: Fast Travel + Live DEX
              </h3>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#574C43]">
                Interactive City Kiosks across every district in Cerria do more than Fast Travel,
                City Jobs, and Public Apartments—they now also open the live DEX &amp; Marketplace
                so you can track real-time CoinGecko Solana charts and run Jupiter swaps from
                anywhere in the city.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onOpenDexKiosk();
              }}
              className="self-start px-4 py-2 rounded-full bg-white text-[#1F1A17] border border-[#D8CEC0] hover:bg-[#F3ECE2] text-[12.5px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F1A17]"
            >
              <Zap className="w-3.5 h-3.5 text-[#0369A1]" />
              <span>View Kiosk</span>
            </button>
          </section>

          {/* 05. More NPC Jobs — Talk to Citizens & Explore */}
          <section className="py-5">
            <h3 className="text-[15px] font-bold text-[#1F1A17]">
              05. More NPC Jobs — Talk to Citizens &amp; Explore
            </h3>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#574C43]">
              Discover 9 city jobs offered by Cerria&apos;s residents—including Glasshouse Cafe
              Barista Shifts, Express Delivery, Harbor Seafood Supply, Scooter Fleet Redistribution,
              Boutique &amp; Cafe Runner, Civic Cleanup Patrol, Park Botanist, Residence Inspector,
              and City Photojournalist. Talk to NPCs around town to unlock gigs, build closeness,
              earn CerBuck and XP, and enjoy exploring the city.
            </p>
          </section>

          {/* 06. Built on Solana */}
          <section className="py-5">
            <h3 className="text-[15px] font-bold text-[#1F1A17]">
              06. Built on Solana
            </h3>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#574C43]">
              Connect Phantom or your embedded Privy Solana wallet to own homes and apartments, rent
              commercial shop lots, price storefronts live in SOL, and share your 3D shop through
              Solana Pay and Blinks.
            </p>
          </section>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 sm:px-8 border-t border-[#E8DFD3] bg-[#F4EEE5] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-2 text-[12px] font-medium text-[#7A6B5D]">
            <span>Market data provided by CoinGecko</span>
            <span aria-hidden="true">·</span>
            <span>Built on Solana</span>
          </div>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
            className="px-4 py-2 rounded-full text-[12.5px] font-semibold text-[#1F1A17] hover:bg-[#E8DFD3] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <span>Explore Cerria</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
