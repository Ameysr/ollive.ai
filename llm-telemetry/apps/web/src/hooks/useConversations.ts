'use client';

import useSWR from 'swr';
import { useState, useCallback } from 'react';
import { api } from '../lib/api';
import { Conversation, CreateConversationRequest } from '../types';

const POLL_INTERVAL = 30000; // 30 seconds

export function useConversations() {
  const [optimisticUpdates, setOptimisticUpdates] = useState<
    Map<string, Partial<Conversation>>
  >(new Map());

  const { data, error, isLoading, mutate } = useSWR(
    '/conversations',
    () => api.conversations.list({ limit: 50 }),
    {
      refreshInterval: POLL_INTERVAL,
      revalidateOnFocus: true,
    }
  );

  const conversations: Conversation[] = (data?.conversations ?? []).map((conv) => {
    const update = optimisticUpdates.get(conv.id);
    return update ? { ...conv, ...update } : conv;
  });

  const createConversation = useCallback(
    async (request: CreateConversationRequest): Promise<Conversation> => {
      const created = await api.conversations.create(request);
      await mutate();
      return created;
    },
    [mutate]
  );

  const cancelConversation = useCallback(
    async (id: string): Promise<void> => {
      // Optimistic update
      setOptimisticUpdates((prev) => {
        const next = new Map(prev);
        next.set(id, { status: 'cancelled', cancelled_at: new Date().toISOString() });
        return next;
      });

      try {
        await api.conversations.cancel(id);
        await mutate();
      } catch (err) {
        // Revert optimistic update on failure
        setOptimisticUpdates((prev) => {
          const next = new Map(prev);
          next.delete(id);
          return next;
        });
        throw err;
      } finally {
        setOptimisticUpdates((prev) => {
          const next = new Map(prev);
          next.delete(id);
          return next;
        });
      }
    },
    [mutate]
  );

  const resumeConversation = useCallback(
    async (id: string): Promise<void> => {
      // Optimistic update
      setOptimisticUpdates((prev) => {
        const next = new Map(prev);
        next.set(id, { status: 'active', cancelled_at: null });
        return next;
      });

      try {
        await api.conversations.resume(id);
        await mutate();
      } catch (err) {
        setOptimisticUpdates((prev) => {
          const next = new Map(prev);
          next.delete(id);
          return next;
        });
        throw err;
      } finally {
        setOptimisticUpdates((prev) => {
          const next = new Map(prev);
          next.delete(id);
          return next;
        });
      }
    },
    [mutate]
  );

  return {
    conversations,
    total: data?.total ?? 0,
    isLoading,
    error,
    createConversation,
    cancelConversation,
    resumeConversation,
    refresh: mutate,
  };
}
