'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useConversations } from '../hooks/useConversations';
import { Conversation } from '../types';

interface ConversationListProps {
  activeConversationId?: string;
}

function formatRelativeTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffSecs = Math.floor(diffMs / 1000);
  const diffMins = Math.floor(diffSecs / 60);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffSecs < 60) return 'just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString();
}

function ConversationItem({
  conversation,
  isActive,
  onCancel,
  onResume,
}: {
  conversation: Conversation;
  isActive: boolean;
  onCancel: (id: string) => void;
  onResume: (id: string) => void;
}) {
  const router = useRouter();
  const [isHovered, setIsHovered] = useState(false);

  const isCancelled = conversation.status === 'cancelled';

  return (
    <div
      className={`relative group px-3 py-3 rounded-lg cursor-pointer transition-colors ${
        isActive
          ? 'bg-[#7c3aed]/20 border border-[#7c3aed]/40'
          : 'hover:bg-[#1a1a1a] border border-transparent'
      }`}
      onClick={() => router.push(`/chat/${conversation.id}`)}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <p className={`text-sm font-medium truncate ${isCancelled ? 'text-[#888888]' : 'text-[#f0f0f0]'}`}>
            {conversation.title ?? 'New Conversation'}
          </p>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-xs text-[#888888] bg-[#2a2a2a] px-2 py-0.5 rounded-full truncate max-w-[120px]">
              {conversation.provider}/{conversation.model}
            </span>
            <span
              className={`text-xs px-2 py-0.5 rounded-full ${
                isCancelled
                  ? 'bg-[#2a2a2a] text-[#888888]'
                  : 'bg-[#22c55e]/10 text-[#22c55e]'
              }`}
            >
              {conversation.status}
            </span>
          </div>
          <p className="text-xs text-[#888888] mt-1">
            {formatRelativeTime(conversation.updated_at)}
          </p>
        </div>
      </div>

      {/* Action buttons on hover */}
      {isHovered && (
        <div
          className="absolute right-2 top-2 flex gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          {isCancelled ? (
            <button
              onClick={() => onResume(conversation.id)}
              className="text-xs px-2 py-1 rounded bg-[#22c55e]/20 text-[#22c55e] hover:bg-[#22c55e]/30 transition-colors"
            >
              Resume
            </button>
          ) : (
            <button
              onClick={() => onCancel(conversation.id)}
              className="text-xs px-2 py-1 rounded bg-[#ef4444]/20 text-[#ef4444] hover:bg-[#ef4444]/30 transition-colors"
            >
              Cancel
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function ConversationList({ activeConversationId }: ConversationListProps) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  const { conversations, isLoading, createConversation, cancelConversation, resumeConversation } =
    useConversations();

  const filtered = conversations.filter((c) => {
    if (!searchQuery) return true;
    const title = c.title ?? 'New Conversation';
    return (
      title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.model.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.provider.toLowerCase().includes(searchQuery.toLowerCase())
    );
  });

  const handleNewChat = async () => {
    if (isCreating) return;
    setIsCreating(true);
    try {
      const conversation = await createConversation({
        provider: 'anthropic',
        model: 'claude-3-5-sonnet-20241022',
        title: undefined,
      });
      router.push(`/chat/${conversation.id}`);
    } catch (err) {
      console.error('Failed to create conversation:', err);
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="flex flex-col h-full">
      {/* New Chat button */}
      <div className="p-3">
        <button
          onClick={() => void handleNewChat()}
          disabled={isCreating}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#7c3aed] hover:bg-[#7c3aed]/80 disabled:opacity-50 text-white text-sm font-medium transition-colors"
        >
          {isCreating ? (
            <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : (
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
          )}
          New Chat
        </button>
      </div>

      {/* Search */}
      <div className="px-3 pb-3">
        <div className="relative">
          <svg
            className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#888888]"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="text"
            placeholder="Search conversations..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg pl-9 pr-3 py-2 text-sm text-[#f0f0f0] placeholder-[#888888] outline-none focus:border-[#7c3aed] transition-colors"
          />
        </div>
      </div>

      {/* Conversation list */}
      <div className="flex-1 overflow-y-auto px-2 space-y-1">
        {isLoading && (
          <div className="flex justify-center py-8">
            <span className="w-5 h-5 border-2 border-[#7c3aed]/30 border-t-[#7c3aed] rounded-full animate-spin" />
          </div>
        )}

        {!isLoading && filtered.length === 0 && (
          <div className="text-center py-8 text-[#888888] text-sm">
            {searchQuery ? 'No conversations match your search' : 'No conversations yet'}
          </div>
        )}

        {filtered.map((conversation) => (
          <ConversationItem
            key={conversation.id}
            conversation={conversation}
            isActive={conversation.id === activeConversationId}
            onCancel={(id) => void cancelConversation(id)}
            onResume={(id) => void resumeConversation(id)}
          />
        ))}
      </div>
    </div>
  );
}
