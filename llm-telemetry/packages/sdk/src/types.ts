export interface LLMProvider {
  name: 'openai' | 'anthropic' | 'gemini';
}

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface LLMRequestOptions {
  model: string;
  messages: ChatMessage[];
  stream?: boolean;
  temperature?: number;
  maxTokens?: number;
  sessionId: string;
  conversationId: string;
  userId?: string;
}

export interface InferenceLog {
  logId: string;                    // uuid v4
  sessionId: string;
  conversationId: string;
  userId?: string;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  latencyMs: number;
  timeToFirstTokenMs?: number;      // for streaming
  status: 'success' | 'error';
  errorCode?: string;
  errorMessage?: string;
  inputPreview: string;             // first 200 chars, PII redacted
  outputPreview: string;            // first 200 chars, PII redacted
  requestTimestamp: string;         // ISO 8601
  responseTimestamp: string;
  finishReason?: string;
  estimatedCostUsd?: number;
}

export interface SDKConfig {
  ingestEndpoint: string;           // http://api:3001/ingest
  flushIntervalMs?: number;         // default 500
  maxBatchSize?: number;            // default 50
  enablePiiRedaction?: boolean;     // default true
  debug?: boolean;
}

export interface ProviderChatResult {
  content: string;
  inputTokens: number;
  outputTokens: number;
  finishReason: string;
}

export interface ProviderStreamChunk {
  chunk: string;
  done: boolean;
  inputTokens?: number;
  outputTokens?: number;
  finishReason?: string;
}
