import { InferenceLog, SDKConfig } from './types';

/**
 * AsyncLogQueue - fire-and-forget batched log ingestion.
 * Never throws. Never blocks the caller.
 */
export class AsyncLogQueue {
  private queue: InferenceLog[] = [];
  private timer: NodeJS.Timeout | null = null;
  private config: SDKConfig;
  private readonly flushIntervalMs: number;
  private readonly maxBatchSize: number;
  private flushing: boolean = false;

  constructor(config: SDKConfig) {
    this.config = config;
    this.flushIntervalMs = config.flushIntervalMs ?? 500;
    this.maxBatchSize = config.maxBatchSize ?? 50;
  }

  push(log: InferenceLog): void {
    this.queue.push(log);

    if (this.queue.length >= this.maxBatchSize) {
      // Flush immediately when batch is full
      this.clearTimer();
      void this.flush();
    } else {
      // Reset the debounce timer
      this.resetTimer();
    }
  }

  private resetTimer(): void {
    this.clearTimer();
    this.timer = setTimeout(() => {
      void this.flush();
    }, this.flushIntervalMs);
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private async flush(): Promise<void> {
    if (this.queue.length === 0) return;
    if (this.flushing) return;

    this.flushing = true;
    const batch = this.queue.splice(0, this.maxBatchSize);

    try {
      await this.sendBatch(batch);
    } catch {
      // Retry once after 1000ms
      await new Promise<void>((resolve) => setTimeout(resolve, 1000));
      try {
        await this.sendBatch(batch);
      } catch (retryErr) {
        // Drop and log - must never crash the caller
        console.error('[LLM-SDK] Failed to flush log batch after retry:', retryErr);
      }
    } finally {
      this.flushing = false;
      // If more items accumulated during flush, schedule another flush
      if (this.queue.length > 0) {
        this.resetTimer();
      }
    }
  }

  private async sendBatch(batch: InferenceLog[]): Promise<void> {
    const endpoint = `${this.config.ingestEndpoint}/batch`;

    if (this.config.debug) {
      console.debug(`[LLM-SDK] Flushing ${batch.length} logs to ${endpoint}`);
    }

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ logs: batch }),
    });

    if (!response.ok) {
      const text = await response.text().catch(() => 'unknown error');
      throw new Error(`Ingest endpoint returned ${response.status}: ${text}`);
    }
  }

  async destroy(): Promise<void> {
    this.clearTimer();
    // Flush any remaining logs
    if (this.queue.length > 0) {
      await this.flush();
    }
  }
}
