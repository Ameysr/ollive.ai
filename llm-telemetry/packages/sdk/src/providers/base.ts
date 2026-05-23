import { LLMRequestOptions, ProviderChatResult, ProviderStreamChunk } from '../types';

interface ModelPricing {
  inputPer1M: number;   // USD per 1M input tokens
  outputPer1M: number;  // USD per 1M output tokens
}

const MODEL_PRICING: Record<string, ModelPricing> = {
  'gpt-4.1':              { inputPer1M: 2.00,  outputPer1M: 8.00  },
  'gpt-4o':               { inputPer1M: 2.50,  outputPer1M: 10.00 },
  'gpt-4o-mini':          { inputPer1M: 0.15,  outputPer1M: 0.60  },
  'gpt-3.5-turbo':        { inputPer1M: 0.50,  outputPer1M: 1.50  },
  'claude-sonnet-4-5':    { inputPer1M: 3.00,  outputPer1M: 15.00 },
  'claude-haiku-4-5':     { inputPer1M: 0.25,  outputPer1M: 1.25  },
  'claude-3-5-sonnet-20241022': { inputPer1M: 3.00, outputPer1M: 15.00 },
  'claude-3-5-haiku-20241022':  { inputPer1M: 0.80, outputPer1M: 4.00  },
  'claude-3-opus-20240229':     { inputPer1M: 15.00, outputPer1M: 75.00 },
};

export abstract class BaseProvider {
  abstract readonly name: string;
  abstract readonly defaultModel: string;

  abstract chat(options: LLMRequestOptions): Promise<ProviderChatResult>;

  abstract chatStream(
    options: LLMRequestOptions
  ): AsyncGenerator<ProviderStreamChunk>;

  /**
   * Estimates cost in USD based on token usage.
   * Returns 0 for unknown models.
   */
  estimateCost(model: string, inputTokens: number, outputTokens: number): number {
    const pricing = MODEL_PRICING[model];
    if (!pricing) return 0;

    const inputCost = (inputTokens / 1_000_000) * pricing.inputPer1M;
    const outputCost = (outputTokens / 1_000_000) * pricing.outputPer1M;
    return inputCost + outputCost;
  }
}
