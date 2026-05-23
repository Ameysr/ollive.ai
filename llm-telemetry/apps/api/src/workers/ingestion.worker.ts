import Redis from 'ioredis';
import { ClickHouseClient } from '@clickhouse/client';
import { getRedis } from '../db/redis';
import { getClickHouseClient, ClickHouseInferenceLog } from '../db/clickhouse';
import { InferenceLog } from '@llm-telemetry/sdk';

// ioredis returns stream entries as [id, [field, value, field, value, ...]]
type RawStreamEntry = [string, string[]];
// XREADGROUP returns [[streamKey, [entry, entry, ...]]]
type XReadGroupResult = [[string, RawStreamEntry[]]] | null;

export class IngestionWorker {
  private redis: Redis;
  private clickhouse: ClickHouseClient;
  private running: boolean = false;
  private currentBatchPromise: Promise<void> | null = null;

  private readonly STREAM_KEY = 'inference_logs_stream';
  private readonly GROUP_NAME = 'ingestion_workers';
  private readonly CONSUMER_NAME = `worker_${process.pid}`;
  private readonly BATCH_SIZE = 100;
  private readonly BLOCK_MS = 1000;

  constructor() {
    this.redis = getRedis();
    this.clickhouse = getClickHouseClient();
  }

  async start(): Promise<void> {
    // Create consumer group if not exists (MKSTREAM creates the stream if needed)
    try {
      await this.redis.xgroup('CREATE', this.STREAM_KEY, this.GROUP_NAME, '0', 'MKSTREAM');
      console.log(`[IngestionWorker] Created consumer group: ${this.GROUP_NAME}`);
    } catch (err) {
      const error = err as Error;
      if (error.message.includes('BUSYGROUP')) {
        console.log(`[IngestionWorker] Consumer group already exists: ${this.GROUP_NAME}`);
      } else {
        throw err;
      }
    }

    // Process any pending messages from previous worker instances
    await this.handlePendingMessages();

    this.running = true;
    console.log(`[IngestionWorker] Starting consumer: ${this.CONSUMER_NAME}`);
    void this.processLoop();
  }

  private async processLoop(): Promise<void> {
    let backoffMs = 100;
    const maxBackoffMs = 30000;

    while (this.running) {
      try {
        // XREADGROUP: block for BLOCK_MS, read up to BATCH_SIZE new messages
        const results = (await this.redis.xreadgroup(
          'GROUP',
          this.GROUP_NAME,
          this.CONSUMER_NAME,
          'COUNT',
          this.BATCH_SIZE,
          'BLOCK',
          this.BLOCK_MS,
          'STREAMS',
          this.STREAM_KEY,
          '>'
        )) as XReadGroupResult;

        if (!results || results.length === 0) {
          backoffMs = 100;
          continue;
        }

        const entries = results[0][1];
        if (!entries || entries.length === 0) {
          backoffMs = 100;
          continue;
        }

        const batchPromise = this.processBatch(entries);
        this.currentBatchPromise = batchPromise;

        try {
          await batchPromise;
          backoffMs = 100;
        } finally {
          this.currentBatchPromise = null;
        }
      } catch (err) {
        if (!this.running) break;

        const error = err as Error;
        console.error(`[IngestionWorker] Error in process loop:`, error.message);

        await new Promise<void>((resolve) => setTimeout(resolve, backoffMs));
        backoffMs = Math.min(backoffMs * 2, maxBackoffMs);
      }
    }

    console.log('[IngestionWorker] Process loop stopped');
  }

  private async processBatch(entries: RawStreamEntry[]): Promise<void> {
    const rows: ClickHouseInferenceLog[] = [];
    const messageIds: string[] = [];

    for (const [id, fields] of entries) {
      messageIds.push(id);

      try {
        // Fields come as flat array: [field1, value1, field2, value2, ...]
        const fieldMap: Record<string, string> = {};
        for (let i = 0; i < fields.length - 1; i += 2) {
          fieldMap[fields[i]] = fields[i + 1];
        }

        const payloadStr = fieldMap['payload'];
        if (!payloadStr) {
          console.warn(`[IngestionWorker] Message ${id} missing payload field`);
          continue;
        }

        const log = JSON.parse(payloadStr) as InferenceLog;

        rows.push({
          log_id: log.logId,
          session_id: log.sessionId,
          conversation_id: log.conversationId,
          user_id: log.userId ?? '',
          provider: log.provider,
          model: log.model,
          input_tokens: log.inputTokens,
          output_tokens: log.outputTokens,
          total_tokens: log.totalTokens,
          latency_ms: log.latencyMs,
          time_to_first_token_ms: log.timeToFirstTokenMs ?? 0,
          status: log.status,
          error_code: log.errorCode ?? '',
          error_message: log.errorMessage ?? '',
          input_preview: log.inputPreview,
          output_preview: log.outputPreview,
          finish_reason: log.finishReason ?? '',
          estimated_cost_usd: log.estimatedCostUsd ?? 0,
          request_timestamp: log.requestTimestamp,
          response_timestamp: log.responseTimestamp,
        });
      } catch (err) {
        console.error(`[IngestionWorker] Failed to parse message ${id}:`, err);
        // Still ack to avoid infinite reprocessing of malformed messages
      }
    }

    // Bulk insert into ClickHouse (only if we have valid rows)
    if (rows.length > 0) {
      await this.clickhouse.insert({
        table: 'inference_logs',
        values: rows,
        format: 'JSONEachRow',
      });
      console.log(`[IngestionWorker] Inserted ${rows.length} logs into ClickHouse`);
    }

    // XACK all processed message IDs after successful insert
    if (messageIds.length > 0) {
      await this.redis.xack(this.STREAM_KEY, this.GROUP_NAME, ...messageIds);
    }
  }

  async stop(): Promise<void> {
    console.log('[IngestionWorker] Stopping...');
    this.running = false;

    if (this.currentBatchPromise) {
      try {
        await this.currentBatchPromise;
      } catch {
        // Ignore errors during shutdown
      }
    }

    console.log('[IngestionWorker] Stopped');
  }

  private async handlePendingMessages(): Promise<void> {
    console.log('[IngestionWorker] Checking for pending messages...');

    try {
      // XPENDING returns summary: [count, minId, maxId, [[consumer, count], ...]]
      // Use range form to get actual message IDs
      const pending = (await this.redis.xpending(
        this.STREAM_KEY,
        this.GROUP_NAME,
        '-',
        '+',
        100
      )) as Array<[string, string, number, number]>;

      if (!pending || pending.length === 0) {
        console.log('[IngestionWorker] No pending messages found');
        return;
      }

      console.log(`[IngestionWorker] Found ${pending.length} pending messages, reclaiming...`);

      const messageIds = pending.map(([id]) => id);

      // XCLAIM: take ownership of these messages
      const claimed = (await this.redis.xclaim(
        this.STREAM_KEY,
        this.GROUP_NAME,
        this.CONSUMER_NAME,
        0, // min-idle-time 0ms
        ...messageIds
      )) as RawStreamEntry[];

      if (claimed && claimed.length > 0) {
        await this.processBatch(claimed);
        console.log(`[IngestionWorker] Processed ${claimed.length} pending messages`);
      }
    } catch (err) {
      console.error('[IngestionWorker] Error handling pending messages:', err);
    }
  }
}
