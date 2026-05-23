'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { api } from '../lib/api';
import { Message, ConversationWithMessages } from '../types';

interface UseChatOptions {
  conversationId: string;
  initialMessages?: Message[];
  provider?: 'anthropic' | 'openai';
  model?: string;
}

interface UseChatReturn {
  messages: Message[];
  isStreaming: boolean;
  sendMessage: (content: string) => Promise<void>;
  cancelStream: () => void;
  error: string | null;
}

function generateTempId(): string {
  return `temp_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

export function useChat({
  conversationId,
  initialMessages = [],
  provider = 'anthropic',
  model,
}: UseChatOptions): UseChatReturn {
  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const eventSourceRef = useRef<EventSource | null>(null);
  const streamingMessageIdRef = useRef<string | null>(null);

  // Sync initial messages when they change (e.g., after navigation)
  useEffect(() => {
    setMessages(initialMessages);
  }, [conversationId]); // eslint-disable-line react-hooks/exhaustive-deps

  const cancelStream = useCallback(() => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }

    if (streamingMessageIdRef.current) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === streamingMessageIdRef.current
            ? { ...m, isStreaming: false, isCancelled: true }
            : m
        )
      );
      streamingMessageIdRef.current = null;
    }

    setIsStreaming(false);
  }, []);

  const sendMessage = useCallback(
    async (content: string): Promise<void> => {
      if (isStreaming) return;
      setError(null);

      const userMsgId = generateTempId();
      const assistantMsgId = generateTempId();

      // Optimistically add user message
      const userMessage: Message = {
        id: userMsgId,
        conversation_id: conversationId,
        role: 'user',
        content,
        token_count: null,
        created_at: new Date().toISOString(),
        sequence_number: messages.length + 1,
      };

      // Add empty streaming assistant message
      const assistantMessage: Message = {
        id: assistantMsgId,
        conversation_id: conversationId,
        role: 'assistant',
        content: '',
        token_count: null,
        created_at: new Date().toISOString(),
        sequence_number: messages.length + 2,
        isStreaming: true,
      };

      setMessages((prev) => [...prev, userMessage, assistantMessage]);
      setIsStreaming(true);
      streamingMessageIdRef.current = assistantMsgId;

      const streamUrl = api.chat.streamUrl(conversationId, content, provider, model);
      const eventSource = new EventSource(streamUrl);
      eventSourceRef.current = eventSource;

      eventSource.onmessage = (event: MessageEvent<string>) => {
        try {
          const data = JSON.parse(event.data) as {
            chunk?: string;
            done?: boolean;
            error?: string;
            usage?: { inputTokens: number; outputTokens: number; latencyMs: number };
          };

          if (data.error) {
            setError(data.error);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId
                  ? { ...m, content: `Error: ${data.error}`, isStreaming: false }
                  : m
              )
            );
            setIsStreaming(false);
            streamingMessageIdRef.current = null;
            eventSource.close();
            eventSourceRef.current = null;
            return;
          }

          if (data.done) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId ? { ...m, isStreaming: false } : m
              )
            );
            setIsStreaming(false);
            streamingMessageIdRef.current = null;
            eventSource.close();
            eventSourceRef.current = null;
            return;
          }

          if (data.chunk) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId
                  ? { ...m, content: m.content + data.chunk }
                  : m
              )
            );
          }
        } catch {
          // Ignore parse errors for individual chunks
        }
      };

      eventSource.onerror = () => {
        setError('Connection error. Please try again.');
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? { ...m, content: m.content || 'Connection error', isStreaming: false }
              : m
          )
        );
        setIsStreaming(false);
        streamingMessageIdRef.current = null;
        eventSource.close();
        eventSourceRef.current = null;
      };
    },
    [conversationId, isStreaming, messages.length, provider, model]
  );

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
      }
    };
  }, []);

  return { messages, isStreaming, sendMessage, cancelStream, error };
}
