import React, { useEffect, useState } from 'react';
import { Phone, PhoneOff, Wifi } from 'lucide-react';
import { soundEngine } from '../game/audio';
import { resolveNpcPhotoUrl, useNpcPortraitVersion } from '../game/npcPortraitRegistry';
import { useAdaptiveViewport } from '../lib/useAdaptiveViewport';

export interface KaiSmartphoneCallOverlayProps {
  callState: 'idle' | 'ringing' | 'answered';
  hasMetKai: boolean;
  clockLabel: string;
  onAccept: () => void;
  onDecline: () => void;
  onEndCall: () => void;
}

export const KaiSmartphoneCallOverlay: React.FC<KaiSmartphoneCallOverlayProps> = ({
  callState,
  hasMetKai,
  clockLabel,
  onAccept,
  onDecline,
  onEndCall,
}) => {
  const viewport = useAdaptiveViewport();
  useNpcPortraitVersion();

  const [isTypingLeadIn, setIsTypingLeadIn] = useState(false);
  const [typedLen, setTypedLen] = useState(0);
  const [callSeconds, setCallSeconds] = useState(0);

  const kaiMessage = hasMetKai
    ? "Whoa, looks like you've been out fishing — nice catch! Whenever you're ready, you can sell your fish to me over at Beachfront Harbor!"
    : "Hey! I heard from Hana we have a new neighbor in Cerria! I'm Kai — I run the fish market over at Beachfront Harbor. Drop by anytime whenever you want to hang out or sell your catch!";

  // Reset call timer & typing sequence whenever callState transitions
  useEffect(() => {
    if (callState !== 'answered') {
      setIsTypingLeadIn(false);
      setTypedLen(0);
      setCallSeconds(0);
      return;
    }

    setCallSeconds(0);
    setTypedLen(0);
    setIsTypingLeadIn(true);

    const leadTimer = window.setTimeout(() => {
      setIsTypingLeadIn(false);
    }, 780);

    const secTimer = window.setInterval(() => {
      setCallSeconds((prev) => prev + 1);
    }, 1000);

    return () => {
      window.clearTimeout(leadTimer);
      window.clearInterval(secTimer);
    };
  }, [callState, kaiMessage]);

  // Natural character-by-character typing with punctuation pauses
  useEffect(() => {
    if (callState !== 'answered' || isTypingLeadIn) return;
    if (typedLen >= kaiMessage.length) return;

    const prevChar = typedLen > 0 ? kaiMessage[typedLen - 1] : '';
    const delayMs =
      prevChar === '.' || prevChar === '!' || prevChar === '?'
        ? 130
        : prevChar === ',' || prevChar === '—' || prevChar === ':'
          ? 80
          : 32;

    const timer = window.setTimeout(() => {
      setTypedLen((prev) => Math.min(kaiMessage.length, prev + 1));
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [callState, isTypingLeadIn, typedLen, kaiMessage]);

  if (callState === 'idle') return null;

  const kaiAvatarUrl = resolveNpcPhotoUrl('npc_kai', 'avatar');
  const isTypingDone = !isTypingLeadIn && typedLen >= kaiMessage.length;
  const formattedCallClock = `${String(Math.floor(callSeconds / 60)).padStart(2, '0')}:${String(
    callSeconds % 60,
  ).padStart(2, '0')}`;

  const positionClass = viewport.isPhonePortrait
    ? 'inset-x-2.5 top-[max(0.6rem,var(--safe-top))] bottom-[max(4.75rem,var(--safe-bottom))] mx-auto max-w-[380px]'
    : viewport.isCompactHeight
      ? 'left-[max(0.75rem,var(--safe-left))] top-2 bottom-2 w-[min(340px,calc(100vw-1.5rem))] max-h-[calc(100dvh-1rem)]'
      : 'left-3 sm:left-4 top-14 bottom-[84px] my-auto w-[min(340px,calc(100vw-1.5rem))] sm:w-[356px] max-h-[min(560px,calc(100dvh-8rem))]';

  return (
    <div
      data-kai-incoming-call="true"
      className={`fixed z-[62] pointer-events-auto transition-all duration-200 ${positionClass}`}
    >
      {/* Cerria OS Smartphone Frame (matches SmartphoneOsModal 1:1, never covers bottom HUD) */}
      <div className="w-full h-full rounded-[32px] overflow-hidden flex flex-col border bg-gradient-to-b from-[#171d2c]/94 via-[#111622]/94 to-[#0c101a]/96 border-white/22 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_24px_70px_rgba(0,0,0,0.62)] text-white backdrop-blur-xl">
        {/* Persistent Smartphone Status Bar */}
        <div className="shrink-0 flex items-center justify-between text-[10.5px] font-medium px-4 pt-3 pb-2 border-b border-white/10 text-white/90">
          <div className="flex items-center gap-1.5">
            <Wifi className="w-3 h-3 text-white/85" aria-hidden="true" />
            <span className="tracking-wide font-semibold">CERRIA OS</span>
          </div>
          <span
            className={`font-mono tabular-nums font-semibold ${
              callState === 'answered' ? 'text-emerald-400' : 'text-white'
            }`}
          >
            {callState === 'answered' ? formattedCallClock : clockLabel}
          </span>
          <span className="font-mono tabular-nums opacity-85">92%</span>
        </div>

        {callState === 'ringing' ? (
          /* State 1: Incoming Call Screen inside Smartphone */
          <div className="flex-1 min-h-0 flex flex-col justify-between p-5">
            <div className="flex-1 flex flex-col items-center justify-center text-center gap-4">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/18 border border-emerald-400/35 text-emerald-300 text-[10px] font-bold uppercase tracking-[0.14em]">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Incoming Call · Beachfront Harbor
              </span>

              {/* Pulsing Ring + Real Kai Profile Photo */}
              <div className="relative flex items-center justify-center my-1">
                <span
                  aria-hidden="true"
                  className="absolute -inset-2 rounded-full border-2 border-teal-400/50 animate-ping"
                />
                <div className="relative w-24 h-24 rounded-full overflow-hidden border-[2.5px] border-teal-300/90 bg-gradient-to-br from-[#0F4C5C] to-[#0E8A96] shadow-[0_12px_32px_rgba(14,138,150,0.45)]">
                  <img
                    src={kaiAvatarUrl}
                    alt="Kai"
                    draggable={false}
                    className="w-full h-full object-cover object-top"
                  />
                </div>
              </div>

              <div className="space-y-0.5">
                <div className="text-xl font-extrabold tracking-tight text-white">Kai</div>
                <div className="text-xs font-medium text-white/65">
                  Fisherman · Kai Fish Market
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-3">
              <button
                type="button"
                data-kai-call-accept="true"
                onClick={() => {
                  soundEngine.playUiClick();
                  soundEngine.stopPhoneRing();
                  onAccept();
                }}
                className="py-3 px-3 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs tracking-wide shadow-md inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors active:scale-95"
              >
                <Phone className="w-3.5 h-3.5 stroke-[2.4]" aria-hidden="true" />
                <span>Accept</span>
              </button>
              <button
                type="button"
                data-kai-call-later="true"
                onClick={() => {
                  soundEngine.playUiClick();
                  soundEngine.stopPhoneRing();
                  onDecline();
                }}
                className="py-3 px-3 rounded-full bg-rose-500/20 hover:bg-rose-500/32 text-rose-200 font-bold text-xs tracking-wide border border-rose-400/35 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors active:scale-95"
              >
                <PhoneOff className="w-3.5 h-3.5 stroke-[2.2]" aria-hidden="true" />
                <span>Decline</span>
              </button>
            </div>
          </div>
        ) : (
          /* State 2: Connected Call — Standard Kai Chat Bubble with Profile Photo & Natural Typing */
          <div className="flex-1 min-h-0 flex flex-col justify-between p-4 gap-3">
            {/* Compact Connected Caller Bar */}
            <div className="shrink-0 flex items-center justify-between px-3 py-2 rounded-2xl bg-white/[0.07] border border-white/12">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-full overflow-hidden border border-teal-300/75 bg-[#0F4C5C] shrink-0">
                  <img
                    src={kaiAvatarUrl}
                    alt="Kai"
                    draggable={false}
                    className="w-full h-full object-cover object-top"
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white leading-tight truncate">Kai</div>
                  <div className="text-[10px] font-semibold text-emerald-400 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    <span>Connected · Voice</span>
                  </div>
                </div>
              </div>
              <span className="text-[10px] font-medium text-white/55 shrink-0">
                Beachfront Harbor
              </span>
            </div>

            {/* Chat Thread Style Kai Bubble with Kai Profile Photo */}
            <div className="flex-1 min-h-0 overflow-y-auto py-1 space-y-3">
              <div className="flex items-start gap-2">
                <div className="w-8 h-8 rounded-full overflow-hidden border border-teal-300/70 bg-[#0F4C5C] shrink-0 mt-0.5 shadow-xs">
                  <img
                    src={kaiAvatarUrl}
                    alt="Kai"
                    draggable={false}
                    className="w-full h-full object-cover object-top"
                  />
                </div>
                <div className="flex-1 min-w-0 flex flex-col items-start">
                  <span className="text-[10px] font-semibold text-white/70 mb-1 px-1">
                    Kai · Beachfront Harbor
                  </span>
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      if (!isTypingDone) {
                        setIsTypingLeadIn(false);
                        setTypedLen(kaiMessage.length);
                      }
                    }}
                    onKeyDown={(e) => {
                      if ((e.key === 'Enter' || e.key === ' ') && !isTypingDone) {
                        e.preventDefault();
                        setIsTypingLeadIn(false);
                        setTypedLen(kaiMessage.length);
                      }
                    }}
                    className="w-full px-3.5 py-2.5 rounded-2xl rounded-tl-sm bg-[#eef0f4]/95 text-slate-900 border border-white/80 shadow-sm cursor-pointer"
                  >
                    {isTypingLeadIn ? (
                      <div className="flex items-center gap-1 py-1" aria-label="Kai is speaking">
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-500 animate-bounce" />
                        <span
                          className="w-1.5 h-1.5 rounded-full bg-slate-500 animate-bounce"
                          style={{ animationDelay: '150ms' }}
                        />
                        <span
                          className="w-1.5 h-1.5 rounded-full bg-slate-500 animate-bounce"
                          style={{ animationDelay: '300ms' }}
                        />
                      </div>
                    ) : (
                      <p className="text-[12.5px] font-medium leading-relaxed text-slate-900">
                        {kaiMessage.slice(0, typedLen)}
                        {!isTypingDone && (
                          <span className="inline-block w-1.5 h-3.5 rounded-full bg-teal-600 ml-0.5 align-middle animate-pulse" />
                        )}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {!hasMetKai && isTypingDone && (
                <div className="px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-[11px] font-semibold">
                  ✓ New daily mission unlocked: Meet Kai at Beachfront Harbor
                </div>
              )}
            </div>

            <button
              type="button"
              data-kai-call-end="true"
              onClick={() => {
                soundEngine.playUiClick();
                onEndCall();
              }}
              className="shrink-0 w-full py-2.5 px-3 rounded-full bg-rose-500 hover:bg-rose-600 text-white font-bold text-xs tracking-wide shadow-sm inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors active:scale-95"
            >
              <PhoneOff className="w-3.5 h-3.5 stroke-[2.2]" aria-hidden="true" />
              <span>End Call</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
