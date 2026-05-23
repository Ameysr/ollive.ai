import Anthropic from '@anthropic-ai/sdk';
import { BaseProvider } from './base';
import { LLMRequestOptions, ProviderChatResult, ProviderStreamChunk } from '../types';

export class AnthropicProvider extends BaseProvider {
  readonly name = 'anthropic';
  readonly defaultModel = 'claude-3-5-sonnet-20241022';

  private client: Anthropic;

  constructor(apiKey?: string) {
    super();
    this.client = new Anthropic({
      apiKey: apiKey ?? process.env['ANTHROPIC_API_KEY'],
    });
  }

  async chat(options: LLMRequestOptions): Promise<ProviderChatResult> {
    try {
      // Separate system messages from conversation messages
      const systemMessages = options.messages
        .filter((m) => m.role === 'system')
        .map((m) => m.content)
        .join('\n');

      const conversationMessages = options.messages
        .filter((m) => m.role !== 'system')
        .map((m) => ({
          role: m.role as 'user' | 'assistant',
          content: m.content,
        }));

      const response = await this.client.messages.create({
        model: options.model ?? this.defaultModel,
        max_tokens: options.maxTokens ?? 4096,
        temperature: options.temperature,
        system: systemMessages || undefined,
        messages: conversationMessages,
      });

      const content = response.content
        .filter((block): block is Anthropic.TextBlock => block.type === 'text')
        .map((block) => block.text)
        .join('');

      return {
        content,
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens,
        finishReason: response.stop_reason ?? 'end_turn',
      };
    } catch (err) {
      const error = err as Error & { status?: number; error?: { type?: string } };
      throw {
        code: error.error?.type ?? 'anthropic_error',
        message: error.message ?? 'Unknown Anthropic error',
      };
    }
  }

  async *chatStream(options: LLMRequestOptions): AsyncGenerator<ProviderStreamChunk> {
    try {
      const systemMessages = options.messages
        .filter((m) => m.role === 'system')
        .map((m) => m.content)
        .join('\n');

      const conversationMessages = options.messages
        .filter((m) => m.role !== 'system')
        .map((m) => ({
          role: m.role as 'user' | 'assistant',
          content: m.content,
        }));

      const stream = this.client.messages.stream({
        model: options.model ?? this.defaultModel,
        max_tokens: options.maxTokens ?? 4096,
        temperature: options.temperature,
        system: systemMessages || undefined,
        messages: conversationMessages,
      });

      let inputTokens = 0;
      let outputTokens = 0;
      let finishReason = 'end_turn';

      for await (const event of stream) {
        if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
          yield {
            chunk: event.delta.text,
            done: false,
          };
        } else if (event.type === 'message_delta') {
          finishReason = event.delta.stop_reason ?? 'end_turn';
          outputTokens = event.usage.output_tokens;
        } else if (event.type === 'message_start') {
          inputTokens = event.message.usage.input_tokens;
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
      const error = err as Error & { error?: { type?: string } };
      throw {
        code: error.error?.type ?? 'anthropic_stream_error',
        message: error.message ?? 'Unknown Anthropic streaming error',
      };
    }
  }
}
