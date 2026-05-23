'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '../../../lib/api';
import { ChatWindow } from '../../../components/ChatWindow';
import { ConversationWithMessages } from '../../../types';

interface ConversationViewProps {
  conversationId: string;
}

export function ConversationView({ conversationId }: ConversationViewProps) {
  const router = useRouter();
  const [conversation, setConversation] = useState<ConversationWithMessages | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setIsLoading(true);
    setError(null);

    api.conversations
      .get(conversationId)
      .then((data) => {
        setConversation(data);
      })
      .catch((err: Error) => {
        setError(err.message);
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, [conversationId]);

  const handleCancel = async () => {
    try {
      await api.conversations.cancel(conversationId);
      setConversation((prev) =>
        prev ? { ...prev, status: 'cancelled', cancelled_at: new Date().toISOString() } : prev
      );
    } catch (err) {
      console.error('Failed to cancel conversation:', err);
    }
  };

  if (isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <span className="w-8 h-8 border-2 border-[#7c3aed]/30 border-t-[#7c3aed] rounded-full animate-spin" />
      </div>
    );
  }

  if (error || !conversation) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center">
          <p className="text-[#ef4444] mb-4">{error ?? 'Conversation not found'}</p>
          <button
            onClick={() => router.push('/chat')}
            className="text-sm text-[#7c3aed] hover:underline"
          >
            Back to conversations
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <header className="flex items-center justify-between px-6 py-4 border-b border-[#2a2a2a] flex-shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="text-[#f0f0f0] font-medium text-sm truncate">
            {conversation.title ?? 'New Conversation'}
          </h1>
          <span className="text-xs text-[#888888] bg-[#1a1a1a] border border-[#2a2a2a] px-2 py-0.5 rounded-full flex-shrink-0">
            {conversation.provider} · {conversation.model}
          </span>
          {conversation.status === 'cancelled' && (
            <span className="text-xs text-[#888888] bg-[#2a2a2a] px-2 py-0.5 rounded-full flex-shrink-0">
              cancelled
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          <span className="text-xs text-[#888888]">
            {conversation.message_count} messages
          </span>
          {conversation.status === 'active' && (
            <button
              onClick={() => void handleCancel()}
              className="text-xs px-3 py-1.5 rounded-lg bg-[#1a1a1a] border border-[#2a2a2a] text-[#888888] hover:text-[#ef4444] hover:border-[#ef4444]/50 transition-colors"
            >
              Cancel
            </button>
          )}
          {conversation.status === 'cancelled' && (
            <button
              onClick={async () => {
                try {
                  const updated = await api.conversations.resume(conversationId);
                  setConversation((prev) => prev ? { ...prev, ...updated } : prev);
                } catch (err) {
                  console.error('Failed to resume:', err);
                }
              }}
              className="text-xs px-3 py-1.5 rounded-lg bg-[#22c55e]/10 border border-[#22c55e]/30 text-[#22c55e] hover:bg-[#22c55e]/20 transition-colors"
            >
              Resume
            </button>
          )}
        </div>
      </header>

      {/* Chat window */}
      <div className="flex-1 overflow-hidden">
        <ChatWindow
          conversationId={conversationId}
          initialMessages={conversation.messages}
          provider={conversation.provider as 'anthropic' | 'openai'}
          model={conversation.model}
          onCancel={() => void handleCancel()}
          conversationStatus={conversation.status}
        />
      </div>
    </div>
  );
}
