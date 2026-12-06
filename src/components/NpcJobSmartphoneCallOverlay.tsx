import React, { useEffect, useRef, useState } from 'react';
import { Check, Phone, PhoneOff, Wifi, X } from 'lucide-react';
import { soundEngine } from '../game/audio';
import { resolveNpcPhotoUrl, useNpcPortraitVersion } from '../game/npcPortraitRegistry';
import { useAdaptiveViewport } from '../lib/useAdaptiveViewport';
import type { CitizenJobIncomingCallProposal } from '../game/cerriaCitizenJobs';

export interface NpcJobSmartphoneCallOverlayProps {
  callState: 'idle' | 'ringing' | 'answered';
  proposal: CitizenJobIncomingCallProposal | null;
  clockLabel: string;
  onAnswerCall: () => void;
  onAcceptJobOffer: () => void;
  onDecline: () => void;
  onEndCall: () => void;
}

export const NpcJobSmartphoneCallOverlay: React.FC<NpcJobSmartphoneCallOverlayProps> = ({
  callState,
  proposal,
  clockLabel,
  onAnswerCall,
  onAcceptJobOffer,
  onDecline,
  onEndCall,
}) => {
  const viewport = useAdaptiveViewport();
  useNpcPortraitVersion();

  const [isTypingLeadIn, setIsTypingLeadIn] = useState(false);
  const [typedLen, setTypedLen] = useState(0);
  const [callSeconds, setCallSeconds] = useState(0);

  // Follow-up conversation state after player clicks Accept inside the NPC offer bubble
  const [offerDecision, setOfferDecision] = useState<'pending' | 'accepted'>('pending');
  const [isReplyTypingLeadIn, setIsReplyTypingLeadIn] = useState(false);
  const [replyTypedLen, setReplyTypedLen] = useState(0);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  const callMessage = proposal?.callMessage ?? '';
  const acceptedReplyMessage = proposal?.acceptedReplyMessage ?? '';
  const isOfferMode = proposal?.mode === 'offer';

  // Start/stop phone ring audio while ringing
  useEffect(() => {
    if (callState === 'ringing' && proposal) {
      soundEngine.playPhoneRing();
      return () => {
        soundEngine.stopPhoneRing();
      };
    }
    soundEngine.stopPhoneRing();
    return undefined;
  }, [callState, proposal]);

  // Reset call timer & typing sequence whenever callState or proposal changes
  useEffect(() => {
    setOfferDecision('pending');
    setIsReplyTypingLeadIn(false);
    setReplyTypedLen(0);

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
    }, 640);

    const secTimer = window.setInterval(() => {
      setCallSeconds((prev) => prev + 1);
    }, 1000);

    return () => {
      window.clearTimeout(leadTimer);
      window.clearInterval(secTimer);
    };
  }, [callState, callMessage, proposal?.mode]);

  // Natural character-by-character typing for initial NPC message
  useEffect(() => {
    if (callState !== 'answered' || isTypingLeadIn) return;
    if (typedLen >= callMessage.length) return;

    const prevChar = typedLen > 0 ? callMessage[typedLen - 1] : '';
    const delayMs =
      prevChar === '.' || prevChar === '!' || prevChar === '?'
        ? 105
        : prevChar === ',' || prevChar === '—' || prevChar === ':'
          ? 65
          : 24;

    const timer = window.setTimeout(() => {
      setTypedLen((prev) => Math.min(callMessage.length, prev + 1));
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [callState, isTypingLeadIn, typedLen, callMessage]);

  // Natural character-by-character typing for NPC follow-up reply after player clicks Accept
  useEffect(() => {
    if (callState !== 'answered' || offerDecision !== 'accepted' || isReplyTypingLeadIn) return;
    if (replyTypedLen >= acceptedReplyMessage.length) return;

    const prevChar = replyTypedLen > 0 ? acceptedReplyMessage[replyTypedLen - 1] : '';
    const delayMs =
      prevChar === '.' || prevChar === '!' || prevChar === '?'
        ? 105
        : prevChar === ',' || prevChar === '—' || prevChar === ':'
          ? 65
          : 24;

    const timer = window.setTimeout(() => {
      setReplyTypedLen((prev) => Math.min(acceptedReplyMessage.length, prev + 1));
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [callState, offerDecision, isReplyTypingLeadIn, replyTypedLen, acceptedReplyMessage]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [typedLen, offerDecision, isReplyTypingLeadIn, replyTypedLen]);

  if (callState === 'idle' || !proposal) return null;

  const npcAvatarUrl = resolveNpcPhotoUrl(proposal.callerCitizenId, 'avatar');
  const isTypingDone = !isTypingLeadIn && typedLen >= callMessage.length;
  const isReplyTypingDone =
    !isReplyTypingLeadIn && replyTypedLen >= acceptedReplyMessage.length;
  const formattedCallClock = `${String(Math.floor(callSeconds / 60)).padStart(2, '0')}:${String(
    callSeconds % 60,
  ).padStart(2, '0')}`;

  const handleAcceptInBubble = () => {
    if (offerDecision !== 'pending') return;
    soundEngine.playUiConfirm();
    setOfferDecision('accepted');
    setIsReplyTypingLeadIn(true);
    setReplyTypedLen(0);
    onAcceptJobOffer();
    window.setTimeout(() => {
      setIsReplyTypingLeadIn(false);
    }, 520);
  };

  const positionClass = viewport.isPhonePortrait
    ? 'inset-x-2.5 top-[max(0.6rem,var(--safe-top))] bottom-[max(4.75rem,var(--safe-bottom))] mx-auto max-w-[380px]'
    : viewport.isCompactHeight
      ? 'left-[max(0.75rem,var(--safe-left))] top-2 bottom-2 w-[min(340px,calc(100vw-1.5rem))] max-h-[calc(100dvh-1rem)]'
      : 'left-3 sm:left-4 top-14 bottom-[84px] my-auto w-[min(340px,calc(100vw-1.5rem))] sm:w-[356px] max-h-[min(560px,calc(100dvh-8rem))]';

  return (
    <div
      data-npc-job-incoming-call="true"
      className={`fixed z-[62] pointer-events-auto transition-all duration-200 ${positionClass}`}
    >
      {/* Cerria OS Smartphone Frame (matches KaiSmartphoneCallOverlay 1:1) */}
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
          /* State 1: Incoming Job Call Screen inside Smartphone */
          <div className="flex-1 min-h-0 flex flex-col justify-between p-5">
            <div className="flex-1 flex flex-col items-center justify-center text-center gap-4">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/18 border border-emerald-400/35 text-emerald-300 text-[10px] font-bold uppercase tracking-[0.14em]">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                {proposal.districtBadge}
              </span>

              {/* Pulsing Ring + Real NPC Caller Profile Photo */}
              <div className="relative flex items-center justify-center my-1">
                <span
                  aria-hidden="true"
                  className="absolute -inset-2 rounded-full border-2 border-emerald-400/50 animate-ping"
                />
                <div className="relative w-24 h-24 rounded-full overflow-hidden border-[2.5px] border-emerald-300/90 bg-gradient-to-br from-[#0F4C5C] to-[#0E8A96] shadow-[0_12px_32px_rgba(16,185,129,0.42)]">
                  <img
                    src={npcAvatarUrl}
                    alt={proposal.callerName}
                    draggable={false}
                    className="w-full h-full object-cover object-top"
                  />
                </div>
              </div>

              <div className="space-y-0.5">
                <div className="text-xl font-extrabold tracking-tight text-white">
                  {proposal.callerName}
                </div>
                <div className="text-xs font-medium text-white/65">
                  {proposal.callerRoleLabel}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-3">
              <button
                type="button"
                data-npc-job-call-accept="true"
                onClick={() => {
                  soundEngine.playUiClick();
                  soundEngine.stopPhoneRing();
                  onAnswerCall();
                }}
                className="py-3 px-3 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs tracking-wide shadow-md inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors active:scale-95"
              >
                <Phone className="w-3.5 h-3.5 stroke-[2.4]" aria-hidden="true" />
                <span>Accept</span>
              </button>
              <button
                type="button"
                data-npc-job-call-decline="true"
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
          /* State 2: Connected Call — NPC Chat Bubble with In-Bubble Accept/Decline & Natural Follow-up Typing */
          <div className="flex-1 min-h-0 flex flex-col justify-between p-4 gap-3">
            {/* Compact Connected Caller Bar */}
            <div className="shrink-0 flex items-center justify-between px-3 py-2 rounded-2xl bg-white/[0.07] border border-white/12">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-full overflow-hidden border border-emerald-300/75 bg-[#0F4C5C] shrink-0">
                  <img
                    src={npcAvatarUrl}
                    alt={proposal.callerName}
                    draggable={false}
                    className="w-full h-full object-cover object-top"
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white leading-tight truncate">
                    {proposal.callerName}
                  </div>
                  <div className="text-[10px] font-semibold text-emerald-400 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    <span>Connected · Voice</span>
                  </div>
                </div>
              </div>
              <span className="text-[10px] font-medium text-white/55 shrink-0 truncate max-w-[130px]">
                {proposal.jobShortLabel}
              </span>
            </div>

            {/* Chat Thread Style NPC Bubble */}
            <div className="flex-1 min-h-0 overflow-y-auto py-1 space-y-3">
              {/* First Bubble: NPC Offer or Completion Message */}
              <div className="flex items-start gap-2">
                <div className="w-8 h-8 rounded-full overflow-hidden border border-emerald-300/70 bg-[#0F4C5C] shrink-0 mt-0.5 shadow-xs">
                  <img
                    src={npcAvatarUrl}
                    alt={proposal.callerName}
                    draggable={false}
                    className="w-full h-full object-cover object-top"
                  />
                </div>
                <div className="flex-1 min-w-0 flex flex-col items-start">
                  <span className="text-[10px] font-semibold text-white/70 mb-1 px-1">
                    {proposal.callerName} · {proposal.callerRoleLabel}
                  </span>
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      if (!isTypingDone) {
                        setIsTypingLeadIn(false);
                        setTypedLen(callMessage.length);
                      }
                    }}
                    onKeyDown={(e) => {
                      if ((e.key === 'Enter' || e.key === ' ') && !isTypingDone) {
                        e.preventDefault();
                        setIsTypingLeadIn(false);
                        setTypedLen(callMessage.length);
                      }
                    }}
                    className="w-full px-3.5 py-2.5 rounded-2xl rounded-tl-sm bg-[#eef0f4]/95 text-slate-900 border border-white/80 shadow-sm cursor-pointer"
                  >
                    {isTypingLeadIn ? (
                      <div
                        className="flex items-center gap-1 py-1"
                        aria-label={`${proposal.callerName} is speaking`}
                      >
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
                        {callMessage.slice(0, typedLen)}
                        {!isTypingDone && (
                          <span className="inline-block w-1.5 h-3.5 rounded-full bg-teal-600 ml-0.5 align-middle animate-pulse" />
                        )}
                      </p>
                    )}

                    {/* In-bubble Accept / Decline Buttons (matches Hana's welcome chat offer card) */}
                    {isOfferMode && isTypingDone && offerDecision === 'pending' && (
                      <div
                        data-npc-job-in-bubble-actions="true"
                        className="mt-2.5 pt-2.5 border-t border-slate-300/75 grid grid-cols-2 gap-1.5"
                      >
                        <button
                          type="button"
                          data-npc-job-offer-accept="true"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleAcceptInBubble();
                          }}
                          className="py-1.5 px-2.5 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white shadow-xs font-semibold text-[11px] cursor-pointer active:scale-[0.99] transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                        >
                          <Check className="w-3.5 h-3.5 shrink-0 stroke-[2.4]" aria-hidden="true" />
                          <span>Accept</span>
                        </button>
                        <button
                          type="button"
                          data-npc-job-offer-decline="true"
                          onClick={(e) => {
                            e.stopPropagation();
                            soundEngine.playUiClick();
                            onDecline();
                          }}
                          className="py-1.5 px-2.5 rounded-full bg-white hover:bg-slate-100 text-slate-800 border border-slate-300/90 shadow-xs font-semibold text-[11px] cursor-pointer active:scale-[0.99] transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                        >
                          <X className="w-3.5 h-3.5 shrink-0 text-slate-600" aria-hidden="true" />
                          <span>Decline</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Player Accepted Bubble + NPC Follow-up Reply Bubble */}
              {isOfferMode && offerDecision === 'accepted' && (
                <>
                  <div className="flex flex-col items-end">
                    <span className="text-[10px] font-semibold text-white/70 mb-1 px-1.5">You</span>
                    <div className="max-w-[85%] px-3.5 py-2 rounded-2xl rounded-tr-sm bg-sky-500 text-white shadow-sm">
                      <p className="text-[12px] font-medium leading-relaxed">
                        {proposal.playerAcceptReply}
                      </p>
                    </div>
                  </div>

                  {acceptedReplyMessage && (
                    <div className="flex items-start gap-2">
                      <div className="w-8 h-8 rounded-full overflow-hidden border border-emerald-300/70 bg-[#0F4C5C] shrink-0 mt-0.5 shadow-xs">
                        <img
                          src={npcAvatarUrl}
                          alt={proposal.callerName}
                          draggable={false}
                          className="w-full h-full object-cover object-top"
                        />
                      </div>
                      <div className="flex-1 min-w-0 flex flex-col items-start">
                        <span className="text-[10px] font-semibold text-white/70 mb-1 px-1">
                          {proposal.callerName}
                        </span>
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => {
                            if (!isReplyTypingDone) {
                              setIsReplyTypingLeadIn(false);
                              setReplyTypedLen(acceptedReplyMessage.length);
                            }
                          }}
                          onKeyDown={(e) => {
                            if ((e.key === 'Enter' || e.key === ' ') && !isReplyTypingDone) {
                              e.preventDefault();
                              setIsReplyTypingLeadIn(false);
                              setReplyTypedLen(acceptedReplyMessage.length);
                            }
                          }}
                          className="w-full px-3.5 py-2.5 rounded-2xl rounded-tl-sm bg-[#eef0f4]/95 text-slate-900 border border-white/80 shadow-sm cursor-pointer"
                        >
                          {isReplyTypingLeadIn ? (
                            <div
                              className="flex items-center gap-1 py-1"
                              aria-label={`${proposal.callerName} is typing`}
                            >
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
                              {acceptedReplyMessage.slice(0, replyTypedLen)}
                              {!isReplyTypingDone && (
                                <span className="inline-block w-1.5 h-3.5 rounded-full bg-teal-600 ml-0.5 align-middle animate-pulse" />
                              )}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}

              <div ref={scrollEndRef} />
            </div>

            <button
              type="button"
              data-npc-job-call-end="true"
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
