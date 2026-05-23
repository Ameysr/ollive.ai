import { v4 as uuidv4 } from 'uuid';
import { BaseProvider } from './providers/base';
import { AsyncLogQueue } from './queue';
import { redactPii } from './pii';
import { InferenceLog, LLMRequestOptions, SDKConfig } from './types';

export class LLMWrapper {
  private provider: BaseProvider;
  private queue: AsyncLogQueue;
  private config: SDKConfig;
  private piiEnabled: boolean;

  constructor(provider: BaseProvider, config: SDKConfig) {
    this.provider = provider;
    this.config = config;
    this.piiEnabled = config.enablePiiRedaction ?? true;
    this.queue = new AsyncLogQueue(config);
  }

  async chat(options: LLMRequestOptions): Promise<{ content: string; log: InferenceLog }> {
    const requestTimestamp = new Date().toISOString();
    const startMs = Date.now();

    try {
      const result = await this.provider.chat(options);
      const responseTimestamp = new Date().toISOString();
      const latencyMs = Date.now() - startMs;

      const lastUserMessage = [...options.messages].reverse().find((m) => m.role === 'user');
      const rawInput = lastUserMessage?.content ?? '';
      const rawOutput = result.content;

      const inputPreview = this.piiEnabled
        ? redactPii(rawInput.slice(0, 200))
        : rawInput.slice(0, 200);

      const outputPreview = this.piiEnabled
        ? redactPii(rawOutput.slice(0, 200))
        : rawOutput.slice(0, 200);

      const log: InferenceLog = {
        logId: uuidv4(),
        sessionId: options.sessionId,
        conversationId: options.conversationId,
        userId: options.userId,
        provider: this.provider.name,
        model: options.model,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        totalTokens: result.inputTokens + result.outputTokens,
        latencyMs,
        status: 'success',
        inputPreview,
        outputPreview,
        requestTimestamp,
        responseTimestamp,
        finishReason: result.finishReason,
        estimatedCostUsd: this.provider.estimateCost(
          options.model,
          result.inputTokens,
          result.outputTokens
        ),
      };

      // Fire-and-forget: never await, never block
      this.queue.push(log);

      return { content: result.content, log };
    } catch (err) {
      const responseTimestamp = new Date().toISOString();
      const latencyMs = Date.now() - startMs;
      const error = err as { code?: string; message?: string };

      const lastUserMessage = [...options.messages].reverse().find((m) => m.role === 'user');
      const rawInput = lastUserMessage?.content ?? '';
      const inputPreview = this.piiEnabled
        ? redactPii(rawInput.slice(0, 200))
        : rawInput.slice(0, 200);

      const log: InferenceLog = {
        logId: uuidv4(),
        sessionId: options.sessionId,
        conversationId: options.conversationId,
        userId: options.userId,
        provider: this.provider.name,
        model: options.model,
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        latencyMs,
        status: 'error',
        errorCode: error.code ?? 'unknown_error',
        errorMessage: error.message ?? 'Unknown error',
        inputPreview,
        outputPreview: '',
        requestTimestamp,
        responseTimestamp,
      };

      this.queue.push(log);
      throw err;
    }
  }

  async *chatStream(options: LLMRequestOptions): AsyncGenerator<string> {
    const requestTimestamp = new Date().toISOString();
    const startMs = Date.now();
    let timeToFirstTokenMs: number | undefined;
    let fullResponse = '';
    let inputTokens = 0;
    let outputTokens = 0;
    let finishReason = 'stop';

    try {
      for await (const chunk of this.provider.chatStream(options)) {
        if (chunk.done) {
          inputTokens = chunk.inputTokens ?? 0;
          outputTokens = chunk.outputTokens ?? 0;
          finishReason = chunk.finishReason ?? 'stop';
          break;
        }

        if (timeToFirstTokenMs === undefined) {
          timeToFirstTokenMs = Date.now() - startMs;
        }

        fullResponse += chunk.chunk;
        yield chunk.chunk;
      }

      const responseTimestamp = new Date().toISOString();
      const latencyMs = Date.now() - startMs;

      const lastUserMessage = [...options.messages].reverse().find((m) => m.role === 'user');
      const rawInput = lastUserMessage?.content ?? '';

      const inputPreview = this.piiEnabled
        ? redactPii(rawInput.slice(0, 200))
        : rawInput.slice(0, 200);

      const outputPreview = this.piiEnabled
        ? redactPii(fullResponse.slice(0, 200))
        : fullResponse.slice(0, 200);

      const log: InferenceLog = {
        logId: uuidv4(),
        sessionId: options.sessionId,
        conversationId: options.conversationId,
        userId: options.userId,
        provider: this.provider.name,
        model: options.model,
        inputTokens,
        outputTokens,
        totalTokens: inputTokens + outputTokens,
        latencyMs,
        timeToFirstTokenMs,
        status: 'success',
        inputPreview,
        outputPreview,
        requestTimestamp,
        responseTimestamp,
        finishReason,
        estimatedCostUsd: this.provider.estimateCost(options.model, inputTokens, outputTokens),
      };

      this.queue.push(log);
    } catch (err) {
      const responseTimestamp = new Date().toISOString();
      const latencyMs = Date.now() - startMs;
      const error = err as { code?: string; message?: string };

      const lastUserMessage = [...options.messages].reverse().find((m) => m.role === 'user');
      const rawInput = lastUserMessage?.content ?? '';
      const inputPreview = this.piiEnabled
        ? redactPii(rawInput.slice(0, 200))
        : rawInput.slice(0, 200);

      const log: InferenceLog = {
        logId: uuidv4(),
        sessionId: options.sessionId,
        conversationId: options.conversationId,
        userId: options.userId,
        provider: this.provider.name,
        model: options.model,
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        latencyMs,
        timeToFirstTokenMs,
        status: 'error',
        errorCode: error.code ?? 'stream_error',
        errorMessage: error.message ?? 'Unknown streaming error',
        inputPreview,
        outputPreview: redactPii(fullResponse.slice(0, 200)),
        requestTimestamp,
        responseTimestamp,
      };

      this.queue.push(log);
      throw err;
    }
  }

  destroy(): void {
    void this.queue.destroy();
  }
}
