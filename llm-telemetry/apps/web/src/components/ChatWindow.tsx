'use client';

import { useEffect, useRef, useState, KeyboardEvent } from 'react';
import { useChat } from '../hooks/useChat';
import { MessageBubble } from './MessageBubble';
import { Message } from '../types';

interface ChatWindowProps {
  conversationId: string;
  initialMessages: Message[];
  provider?: 'anthropic' | 'openai';
  model?: string;
  onCancel?: () => void;
  conversationStatus?: 'active' | 'cancelled' | 'archived';
}

export function ChatWindow({
  conversationId,
  initialMessages,
  provider = 'anthropic',
  model,
  onCancel,
  conversationStatus = 'active',
}: ChatWindowProps) {
  const [inputValue, setInputValue] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const { messages, isStreaming, sendMessage, cancelStream, error } = useChat({
    conversationId,
    initialMessages,
    provider,
    model,
  });

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async () => {
    const content = inputValue.trim();
    if (!content || isStreaming || conversationStatus !== 'active') return;

    setInputValue('');
    // Reset textarea height
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }

    await sendMessage(content);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInputValue(e.target.value);
    // Auto-resize textarea
    e.target.style.height = 'auto';
    e.target.style.height = `${Math.min(e.target.scrollHeight, 200)}px`;
  };

  const isCancelled = conversationStatus === 'cancelled';

  return (
    <div className="flex flex-col h-full bg-[#0f0f0f]">
      {/* Messages area */}
      <div className="flex-1 overflow-y-auto px-4 py-6 space-y-1">
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full text-center">
            <div className="w-16 h-16 rounded-full bg-[#7c3aed]/20 flex items-center justify-center mb-4">
              <svg className="w-8 h-8 text-[#7c3aed]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
              </svg>
            </div>
            <p className="text-[#888888] text-sm">Start a conversation</p>
            <p className="text-[#888888] text-xs mt-1">
              Using {provider} · {model ?? 'default model'}
            </p>
          </div>
        )}

        {messages.map((message) => (
          <MessageBubble key={message.id} message={message} />
        ))}

        {error && (
          <div className="flex justify-center">
            <div className="bg-[#ef4444]/10 border border-[#ef4444]/30 text-[#ef4444] text-sm px-4 py-2 rounded-lg">
              {error}
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input area */}
      <div className="border-t border-[#2a2a2a] p-4">
        {isCancelled ? (
          <div className="text-center text-[#888888] text-sm py-2">
            This conversation has been cancelled.
          </div>
        ) : (
          <div className="flex items-end gap-3">
            <div className="flex-1 bg-[#1a1a1a] border border-[#2a2a2a] rounded-xl overflow-hidden focus-within:border-[#7c3aed] transition-colors">
              <textarea
                ref={textareaRef}
                value={inputValue}
                onChange={handleTextareaChange}
                onKeyDown={handleKeyDown}
                placeholder="Type a message... (Enter to send, Shift+Enter for newline)"
                disabled={isStreaming}
                rows={1}
                className="w-full bg-transparent text-[#f0f0f0] placeholder-[#888888] px-4 py-3 text-sm resize-none outline-none disabled:opacity-50"
                style={{ minHeight: '48px', maxHeight: '200px' }}
              />
            </div>

            {isStreaming ? (
              <button
                onClick={cancelStream}
                className="flex-shrink-0 w-10 h-10 rounded-xl bg-[#ef4444] hover:bg-[#ef4444]/80 text-white flex items-center justify-center transition-colors"
                title="Cancel stream"
              >
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                  <rect x="6" y="6" width="12" height="12" rx="1" />
                </svg>
              </button>
            ) : (
              <button
                onClick={() => void handleSend()}
                disabled={!inputValue.trim() || isStreaming}
                className="flex-shrink-0 w-10 h-10 rounded-xl bg-[#7c3aed] hover:bg-[#7c3aed]/80 disabled:opacity-40 disabled:cursor-not-allowed text-white flex items-center justify-center transition-colors"
                title="Send message"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                </svg>
              </button>
            )}

            {onCancel && !isCancelled && (
              <button
                onClick={onCancel}
                className="flex-shrink-0 px-3 h-10 rounded-xl bg-[#1a1a1a] border border-[#2a2a2a] hover:border-[#ef4444] text-[#888888] hover:text-[#ef4444] text-xs transition-colors"
                title="Cancel conversation"
              >
                End
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
