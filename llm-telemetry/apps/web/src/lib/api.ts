import {
  Conversation,
  ConversationWithMessages,
  ListConversationsResponse,
  CreateConversationRequest,
} from '../types';

const API_BASE = process.env['NEXT_PUBLIC_API_URL'] ?? 'http://localhost:3001';

async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
    ...options,
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error((error as { error?: string }).error ?? `HTTP ${response.status}`);
  }

  return response.json() as Promise<T>;
}

export const api = {
  conversations: {
    list: (params?: {
      limit?: number;
      offset?: number;
      status?: string;
    }): Promise<ListConversationsResponse> => {
      const query = new URLSearchParams();
      if (params?.limit) query.set('limit', String(params.limit));
      if (params?.offset) query.set('offset', String(params.offset));
      if (params?.status) query.set('status', params.status);
      const qs = query.toString();
      return apiFetch<ListConversationsResponse>(`/conversations${qs ? `?${qs}` : ''}`);
    },

    get: (id: string): Promise<ConversationWithMessages> =>
      apiFetch<ConversationWithMessages>(`/conversations/${id}`),

    create: (data: CreateConversationRequest): Promise<Conversation> =>
      apiFetch<Conversation>('/conversations', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    cancel: (id: string): Promise<{ success: boolean }> =>
      apiFetch<{ success: boolean }>(`/conversations/${id}`, {
        method: 'DELETE',
      }),

    resume: (id: string): Promise<Conversation> =>
      apiFetch<Conversation>(`/conversations/${id}/resume`, {
        method: 'POST',
      }),
  },

  chat: {
    send: (data: {
      conversationId: string;
      message: string;
      provider?: 'anthropic' | 'openai';
      model?: string;
    }) =>
      apiFetch<{
        message: { id: string; role: string; content: string; createdAt: string };
        usage: { inputTokens: number; outputTokens: number; latencyMs: number };
      }>('/chat', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    streamUrl: (
      conversationId: string,
      message: string,
      provider?: string,
      model?: string
    ): string => {
      const params = new URLSearchParams({ message });
      if (provider) params.set('provider', provider);
      if (model) params.set('model', model);
      return `${API_BASE}/chat/${conversationId}/stream?${params.toString()}`;
    },
  },
};
