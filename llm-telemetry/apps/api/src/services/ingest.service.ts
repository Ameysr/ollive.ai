import { getRedis } from '../db/redis';
import { redactPii } from '@llm-telemetry/sdk';
import { InferenceLog } from '@llm-telemetry/sdk';

export const STREAM_KEY = 'inference_logs_stream';

export async function queueLogs(logs: InferenceLog[]): Promise<number> {
  const redis = getRedis();
  const pipeline = redis.pipeline();

  for (const log of logs) {
    // Apply PII redaction as a safety net (defense in depth)
    const sanitizedLog: InferenceLog = {
      ...log,
      inputPreview: redactPii(log.inputPreview),
      outputPreview: redactPii(log.outputPreview),
      errorMessage: log.errorMessage ? redactPii(log.errorMessage) : log.errorMessage,
    };

    pipeline.xadd(STREAM_KEY, '*', 'payload', JSON.stringify(sanitizedLog));
  }

  await pipeline.exec();
  return logs.length;
}

export async function getQueueDepth(): Promise<number> {
  const redis = getRedis();
  const length = await redis.xlen(STREAM_KEY);
  return length;
}
