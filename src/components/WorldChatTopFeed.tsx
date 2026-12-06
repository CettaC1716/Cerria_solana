import React from 'react';
import { soundEngine } from '../game/audio';
import type { WorldChatTopFeedItem } from '../lib/worldChatFeedHelper';

interface WorldChatTopFeedProps {
  items: ReadonlyArray<WorldChatTopFeedItem>;
  onOpenPublicChat: () => void;
}

export const WorldChatTopFeed: React.FC<WorldChatTopFeedProps> = ({
  items,
  onOpenPublicChat,
}) => {
  if (items.length === 0) {
    return null;
  }

  return (
    <div
      data-world-chat-top-feed="true"
      className="pointer-events-auto w-[min(276px,64vw)] sm:w-[300px] flex flex-col items-start select-none"
    >
      <button
        type="button"
        data-world-chat-feed-list="true"
        onClick={() => {
          soundEngine.playUiClick();
          onOpenPublicChat();
        }}
        className="w-full flex flex-col gap-1.5 text-left rounded-xl px-2.5 py-1.5 bg-gradient-to-r from-slate-950/50 via-slate-950/28 to-transparent hover:from-slate-950/70 hover:via-slate-950/42 backdrop-blur-[2px] cursor-pointer transition-all active:scale-[0.99]"
        title="Tap to open Public Chat in Smartphone"
      >
        {items.map((item) => (
          <div
            key={item.id}
            data-world-chat-feed-item={item.kind}
            className="w-full min-w-0 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]"
          >
            <div className="text-[12.5px] font-bold text-white leading-tight truncate">
              {item.title}
            </div>
            <div className="text-[12px] font-normal text-white/95 leading-snug line-clamp-2 break-words">
              {item.snippet}
            </div>
          </div>
        ))}
      </button>
    </div>
  );
};
