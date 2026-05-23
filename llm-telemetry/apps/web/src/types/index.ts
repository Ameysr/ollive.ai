export interface Conversation {
  id: string;
  user_id: string | null;
  title: string | null;
  provider: string;
  model: string;
  status: 'active' | 'cancelled' | 'archived';
  message_count: number;
  total_tokens: number;
  created_at: string;
  updated_at: string;
  cancelled_at: string | null;
}

export interface Message {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  token_count: number | null;
  created_at: string;
  sequence_number: number;
  // UI-only fields
  isStreaming?: boolean;
  isCancelled?: boolean;
}

export interface ConversationWithMessages extends Conversation {
  messages: Message[];
}

export interface ChatResponse {
  message: {
    id: string;
    role: string;
    content: string;
    createdAt: string;
  };
  usage: {
    inputTokens: number;
    outputTokens: number;
    latencyMs: number;
  };
}

export interface CreateConversationRequest {
  provider: 'anthropic' | 'openai';
  model: string;
  title?: string;
}

export interface ListConversationsResponse {
  conversations: Conversation[];
  total: number;
}
