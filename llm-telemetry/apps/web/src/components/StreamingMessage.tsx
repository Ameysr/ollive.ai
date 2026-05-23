'use client';

interface StreamingMessageProps {
  content: string;
}

export function StreamingMessage({ content }: StreamingMessageProps) {
  return (
    <div className="flex justify-start mb-4">
      <div className="w-8 h-8 rounded-full bg-[#7c3aed] flex items-center justify-center text-white text-xs font-bold mr-3 flex-shrink-0 mt-1">
        AI
      </div>
      <div className="max-w-[75%] rounded-2xl rounded-tl-sm px-4 py-3 bg-[#1a1a1a] text-[#f0f0f0] border border-[#2a2a2a]">
        {content ? (
          <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
            {content}
            <span className="inline-block w-2 h-4 bg-[#7c3aed] ml-1 animate-pulse rounded-sm" />
          </p>
        ) : (
          <div className="flex items-center gap-1 py-1">
            <span className="w-2 h-2 bg-[#7c3aed] rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
            <span className="w-2 h-2 bg-[#7c3aed] rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
            <span className="w-2 h-2 bg-[#7c3aed] rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
          </div>
        )}
      </div>
    </div>
  );
}
