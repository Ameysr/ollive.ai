import OpenAI from 'openai';
import { BaseProvider } from './base';
import { LLMRequestOptions, ProviderChatResult, ProviderStreamChunk } from '../types';

export class OpenAIProvider extends BaseProvider {
  readonly name = 'openai';
  readonly defaultModel = 'gpt-4o-mini';

  private client: OpenAI;

  constructor(apiKey?: string) {
    super();
    this.client = new OpenAI({
      apiKey: apiKey ?? process.env['OPENAI_API_KEY'],
    });
  }

  async chat(options: LLMRequestOptions): Promise<ProviderChatResult> {
    try {
      const response = await this.client.chat.completions.create({
        model: options.model ?? this.defaultModel,
        messages: options.messages.map((m) => ({
          role: m.role,
          content: m.content,
        })),
        temperature: options.temperature,
        max_tokens: options.maxTokens,
        stream: false,
      });

      const choice = response.choices[0];
      if (!choice) {
        throw { code: 'no_choice', message: 'OpenAI returned no choices' };
      }

      return {
        content: choice.message.content ?? '',
        inputTokens: response.usage?.prompt_tokens ?? 0,
        outputTokens: response.usage?.completion_tokens ?? 0,
        finishReason: choice.finish_reason ?? 'stop',
      };
    } catch (err) {
      const error = err as Error & { code?: string; status?: number };
      // Re-throw structured errors as-is
      if ('code' in error && 'message' in error && typeof (error as { code: unknown }).code === 'string') {
        throw err;
      }
      throw {
        code: error.code ?? 'openai_error',
        message: error.message ?? 'Unknown OpenAI error',
      };
    }
  }

  async *chatStream(options: LLMRequestOptions): AsyncGenerator<ProviderStreamChunk> {
    try {
      const stream = await this.client.chat.completions.create({
        model: options.model ?? this.defaultModel,
        messages: options.messages.map((m) => ({
          role: m.role,
          content: m.content,
        })),
        temperature: options.temperature,
        max_tokens: options.maxTokens,
        stream: true,
        stream_options: { include_usage: true },
      });

      let inputTokens = 0;
      let outputTokens = 0;
      let finishReason = 'stop';

      for await (const chunk of stream) {
        const delta = chunk.choices[0]?.delta?.content;
        const finish = chunk.choices[0]?.finish_reason;

        if (finish) {
          finishReason = finish;
        }

        // Usage comes in the final chunk when stream_options.include_usage is set
        if (chunk.usage) {
          inputTokens = chunk.usage.prompt_tokens;
          outputTokens = chunk.usage.completion_tokens;
        }

        if (delta) {
          yield {
            chunk: delta,
            done: false,
          };
        }
      }

      yield {
        chunk: '',
        done: true,
        inputTokens,
        outputTokens,
        finishReason,
      };
    } catch (err) {
      const error = err as Error & { code?: string };
      throw {
        code: error.code ?? 'openai_stream_error',
        message: error.message ?? 'Unknown OpenAI streaming error',
      };
    }
  }
}
