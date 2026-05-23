'use client';

import { Message } from '../types';

interface MessageBubbleProps {
  message: Message;
}

export function MessageBubble({ message }: MessageBubbleProps) {
  const isUser = message.role === 'user';
  const isSystem = message.role === 'system';

  if (isSystem) {
    return (
      <div className="flex justify-center my-2">
        <span className="text-xs text-[#888888] bg-[#1a1a1a] px-3 py-1 rounded-full border border-[#2a2a2a]">
          {message.content}
        </span>
      </div>
    );
  }

  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'} mb-4`}>
      {!isUser && (
        <div className="w-8 h-8 rounded-full bg-[#7c3aed] flex items-center justify-center text-white text-xs font-bold mr-3 flex-shrink-0 mt-1">
          AI
        </div>
      )}
      <div
        className={`max-w-[75%] rounded-2xl px-4 py-3 ${
          isUser
            ? 'bg-[#7c3aed] text-white rounded-tr-sm'
            : 'bg-[#1a1a1a] text-[#f0f0f0] border border-[#2a2a2a] rounded-tl-sm'
        } ${message.isCancelled ? 'opacity-60' : ''}`}
      >
        <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
          {message.content}
          {message.isStreaming && (
            <span className="inline-block w-2 h-4 bg-[#7c3aed] ml-1 animate-pulse rounded-sm" />
          )}
        </p>
        {message.isCancelled && (
          <p className="text-xs text-[#888888] mt-1 italic">cancelled</p>
        )}
      </div>
      {isUser && (
        <div className="w-8 h-8 rounded-full bg-[#2a2a2a] flex items-center justify-center text-[#888888] text-xs font-bold ml-3 flex-shrink-0 mt-1">
          U
        </div>
      )}
    </div>
  );
}
