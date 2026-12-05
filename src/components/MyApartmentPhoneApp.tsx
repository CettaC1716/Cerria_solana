import React from 'react';
import { Building2, DoorOpen } from 'lucide-react';
import { soundEngine } from '../game/audio';

export interface MyApartmentPhoneAppProps {
  hasOwnedHouse: boolean;
  ownerDisplayName: string;
  architectureTitle: string;
  architectureImageSrc: string;
  deedBadgeLabel?: string | null;
  onEnterMyApartment: () => void;
}

const APARTMENT_RING_SLOTS = Array.from({ length: 10 }, (_, idx) => idx);

const ApartmentSpiralRings: React.FC = () => (
  <div
    aria-hidden="true"
    className="pointer-events-none absolute top-0 inset-x-5 z-20 flex items-start justify-between"
  >
    {APARTMENT_RING_SLOTS.map((slot) => (
      <svg
        key={slot}
        viewBox="0 0 18 24"
        className="w-[15px] h-[22px] drop-shadow-[0_2px_2px_rgba(0,0,0,0.4)]"
      >
        <defs>
          <linearGradient id={`aptSpiralWire-${slot}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f8fafc" />
            <stop offset="45%" stopColor="#cbd5e1" />
            <stop offset="100%" stopColor="#64748b" />
          </linearGradient>
        </defs>
        <circle cx="9" cy="18.2" r="3.1" fill="#0f172a" fillOpacity="0.88" />
        <circle cx="9" cy="18.2" r="2.1" fill="#020617" fillOpacity="0.82" />
        <path
          d="M5.6 18.2 C5.0 7.2, 5.4 2.2, 7.6 2.2 C9.3 2.2, 9.6 7.5, 8.9 18.2"
          fill="none"
          stroke={`url(#aptSpiralWire-${slot})`}
          strokeWidth="1.9"
          strokeLinecap="round"
        />
        <path
          d="M9.6 18.2 C9.0 7.2, 9.4 2.2, 11.6 2.2 C13.3 2.2, 13.6 7.5, 12.9 18.2"
          fill="none"
          stroke={`url(#aptSpiralWire-${slot})`}
          strokeWidth="1.9"
          strokeLinecap="round"
        />
      </svg>
    ))}
  </div>
);

export const MyApartmentPhoneApp: React.FC<MyApartmentPhoneAppProps> = ({
  hasOwnedHouse,
  ownerDisplayName,
  architectureTitle,
  architectureImageSrc,
  deedBadgeLabel,
  onEnterMyApartment,
}) => {
  return (
    <div
      data-my-apartment-phone-app="true"
      className="flex-1 min-h-0 flex flex-col text-white overflow-hidden"
    >
      {/* Clean App Header */}
      <div className="px-4 pt-2 pb-2.5 border-b border-white/10 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-rose-400 to-orange-500 flex items-center justify-center shadow-sm shrink-0">
            <Building2 className="w-4 h-4 text-white" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold tracking-tight text-white truncate">My Apartment</h2>
            <p className="text-[10.5px] text-white/60 truncate">
              {hasOwnedHouse ? `${ownerDisplayName}'s Residence` : 'Private City Residence'}
            </p>
          </div>
        </div>
        {hasOwnedHouse && deedBadgeLabel && (
          <span className="px-2.5 py-0.5 rounded-full text-[9.5px] font-mono font-bold bg-[#22293b] text-emerald-300 border border-white/15 shrink-0">
            {deedBadgeLabel}
          </span>
        )}
      </div>

      {/* Body — Signature Metal Spiral-Ring Bound Porcelain Residence Pass */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3.5 flex flex-col justify-center">
        <div className="relative pt-3">
          <ApartmentSpiralRings />

          {!hasOwnedHouse ? (
            <div
              data-my-apartment-empty-state="true"
              style={{
                background: 'linear-gradient(180deg, #fafafa 0%, #f2f3f6 100%)',
                boxShadow: '0 14px 30px rgba(0,0,0,0.42), inset 0 1px 0 rgba(255,255,255,0.9)',
              }}
              className="rounded-[22px] p-6 border border-white/80 text-center text-neutral-900 space-y-2.5 select-none"
            >
              <div className="w-12 h-12 mx-auto rounded-2xl bg-neutral-200/80 text-neutral-600 flex items-center justify-center">
                <Building2 className="w-6 h-6" aria-hidden="true" />
              </div>
              <div className="text-sm font-black tracking-tight text-neutral-900">
                No Deed Yet
              </div>
              <p className="text-[11px] text-neutral-600 leading-relaxed max-w-[230px] mx-auto">
                Visit Hana at West Plaza Commercial Hub to purchase your first Glass Modern House or
                Spring Courtyard Villa.
              </p>
            </div>
          ) : (
            <div
              style={{
                background: 'linear-gradient(180deg, #fafafa 0%, #f2f3f6 100%)',
                boxShadow: '0 14px 30px rgba(0,0,0,0.42), inset 0 1px 0 rgba(255,255,255,0.9)',
              }}
              className="rounded-[22px] overflow-hidden border border-white/80 text-neutral-900"
            >
              {/* Real Apartment Exterior Image */}
              <div className="h-44 w-full overflow-hidden bg-slate-200 relative">
                <img
                  src={architectureImageSrc || '/assets/kiosk/glass_modern_exterior.jpg'}
                  alt={architectureTitle}
                  className="w-full h-full object-cover"
                />
              </div>

              {/* Clean Porcelain Footer */}
              <div className="p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                      Private Residence
                    </div>
                    <div className="text-[15px] font-black tracking-tight text-neutral-950 leading-tight mt-0.5 truncate">
                      {architectureTitle}
                    </div>
                  </div>
                  {deedBadgeLabel && (
                    <span className="px-2 py-0.5 rounded-md bg-neutral-900 text-white font-mono text-[9.5px] font-bold shrink-0">
                      {deedBadgeLabel}
                    </span>
                  )}
                </div>

                <p className="text-[11px] text-neutral-600 leading-snug">
                  Enter your apartment anytime to decorate rooms and manage visitor access.
                </p>

                <button
                  type="button"
                  data-smartphone-enter-my-apartment-btn="true"
                  onClick={() => {
                    soundEngine.playUiConfirm();
                    onEnterMyApartment();
                  }}
                  className="w-full py-2.5 px-4 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white font-extrabold text-xs tracking-wide flex items-center justify-center gap-2 shadow-md active:scale-[0.98] transition-all cursor-pointer"
                >
                  <DoorOpen className="w-4 h-4" aria-hidden="true" />
                  <span>Enter My Apartment</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
