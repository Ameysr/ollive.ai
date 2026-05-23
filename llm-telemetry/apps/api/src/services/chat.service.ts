import { LLMWrapper, AnthropicProvider, OpenAIProvider, SDKConfig } from '@llm-telemetry/sdk';
import { config } from '../config';
import {
  getConversationById,
  getLastMessages,
  addMessage,
  updateConversationStats,
  Message,
} from './conversation.service';

const sdkConfig: SDKConfig = {
  ingestEndpoint: config.sdk.ingestEndpoint,
  flushIntervalMs: config.sdk.flushIntervalMs,
  maxBatchSize: config.sdk.maxBatchSize,
  enablePiiRedaction: config.sdk.enablePiiRedaction,
};

// Singleton wrappers — reused across requests so the queue is shared
let anthropicWrapper: LLMWrapper | null = null;
let openaiWrapper: LLMWrapper | null = null;

function getWrapper(provider: 'anthropic' | 'openai'): LLMWrapper {
  if (provider === 'anthropic') {
    if (!anthropicWrapper) {
      anthropicWrapper = new LLMWrapper(
        new AnthropicProvider(config.llm.anthropicApiKey || undefined),
        sdkConfig
      );
    }
    return anthropicWrapper;
  }

  if (!openaiWrapper) {
    openaiWrapper = new LLMWrapper(
      new OpenAIProvider(config.llm.openaiApiKey || undefined),
      sdkConfig
    );
  }
  return openaiWrapper;
}

export function destroyWrappers(): void {
  anthropicWrapper?.destroy();
  openaiWrapper?.destroy();
  anthropicWrapper = null;
  openaiWrapper = null;
}

export interface ChatResult {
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

export async function processChat(
  conversationId: string,
  userMessage: string,
  providerName: 'anthropic' | 'openai' = 'anthropic',
  modelOverride?: string
): Promise<ChatResult> {
  const conversation = await getConversationById(conversationId);
  if (!conversation) {
    throw Object.assign(new Error('Conversation not found'), { statusCode: 404 });
  }
  if (conversation.status === 'cancelled') {
    throw Object.assign(new Error('Conversation is cancelled'), { statusCode: 400 });
  }

  const model = modelOverride ?? conversation.model;
  const lastMessages = await getLastMessages(conversationId, 10);

  const messages = [
    ...lastMessages.map((m: Message) => ({
      role: m.role as 'user' | 'assistant' | 'system',
      content: m.content,
    })),
    { role: 'user' as const, content: userMessage },
  ];

  const wrapper = getWrapper(providerName);

  const { content, log } = await wrapper.chat({
    model,
    messages,
    sessionId: conversationId,
    conversationId,
    maxTokens: 4096,
  });

  // Save user message
  await addMessage({
    conversationId,
    role: 'user',
    content: userMessage,
    tokenCount: log.inputTokens,
  });

  // Save assistant message
  const assistantMsg = await addMessage({
    conversationId,
    role: 'assistant',
    content,
    tokenCount: log.outputTokens,
  });

  // Update conversation stats
  await updateConversationStats(conversationId, log.totalTokens);

  return {
    message: {
      id: assistantMsg.id,
      role: assistantMsg.role,
      content: assistantMsg.content,
      createdAt: assistantMsg.created_at,
    },
    usage: {
      inputTokens: log.inputTokens,
      outputTokens: log.outputTokens,
      latencyMs: log.latencyMs,
    },
  };
}

export interface StreamEvent {
  chunk: string;
  done: boolean;
  usage?: {
    inputTokens: number;
    outputTokens: number;
    latencyMs: number;
  };
}

export async function* processChatStream(
  conversationId: string,
  userMessage: string,
  providerName: 'anthropic' | 'openai' = 'anthropic',
  modelOverride?: string
): AsyncGenerator<StreamEvent> {
  const conversation = await getConversationById(conversationId);
  if (!conversation) {
    throw Object.assign(new Error('Conversation not found'), { statusCode: 404 });
  }
  if (conversation.status === 'cancelled') {
    throw Object.assign(new Error('Conversation is cancelled'), { statusCode: 400 });
  }

  const model = modelOverride ?? conversation.model;
  const lastMessages = await getLastMessages(conversationId, 10);

  const messages = [
    ...lastMessages.map((m: Message) => ({
      role: m.role as 'user' | 'assistant' | 'system',
      content: m.content,
    })),
    { role: 'user' as const, content: userMessage },
  ];

  const wrapper = getWrapper(providerName);
  let fullResponse = '';
  const startMs = Date.now();

  // The SDK's chatStream handles logging internally (fire-and-forget)
  for await (const chunk of wrapper.chatStream({
    model,
    messages,
    sessionId: conversationId,
    conversationId,
    maxTokens: 4096,
  })) {
    fullResponse += chunk;
    yield { chunk, done: false };
  }

  const latencyMs = Date.now() - startMs;

  // Save messages to postgres after stream completes (full response, not chunks)
  await addMessage({ conversationId, role: 'user', content: userMessage });
  await addMessage({ conversationId, role: 'assistant', content: fullResponse });
  await updateConversationStats(conversationId, 0);

  yield {
    chunk: '',
    done: true,
    usage: { inputTokens: 0, outputTokens: 0, latencyMs },
  };
}
