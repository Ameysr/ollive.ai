import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { queueLogs, getQueueDepth } from '../services/ingest.service';
import { InferenceLog } from '@llm-telemetry/sdk';

const InferenceLogSchema = z.object({
  logId: z.string().min(1),
  sessionId: z.string().min(1),
  conversationId: z.string().min(1),
  userId: z.string().optional(),
  provider: z.string().min(1),
  model: z.string().min(1),
  inputTokens: z.number().int().min(0),
  outputTokens: z.number().int().min(0),
  totalTokens: z.number().int().min(0),
  latencyMs: z.number().int().min(0),
  timeToFirstTokenMs: z.number().int().min(0).optional(),
  status: z.enum(['success', 'error']),
  errorCode: z.string().optional(),
  errorMessage: z.string().optional(),
  inputPreview: z.string(),
  outputPreview: z.string(),
  requestTimestamp: z.string(),
  responseTimestamp: z.string(),
  finishReason: z.string().optional(),
  estimatedCostUsd: z.number().min(0).optional(),
});

const BatchBodySchema = z.object({
  logs: z.array(InferenceLogSchema).min(1).max(500),
});

export async function ingestRoutes(fastify: FastifyInstance): Promise<void> {
  // POST /ingest/batch
  // Must respond in under 10ms - only validate + Redis push
  fastify.post(
    '/ingest/batch',
    {
      schema: {
        tags: ['ingest'],
        body: {
          type: 'object',
          required: ['logs'],
          properties: {
            logs: { type: 'array' },
          },
        },
      },
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const parsed = BatchBodySchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: 'Invalid request body',
          details: parsed.error.flatten(),
        });
      }

      const { logs } = parsed.data;

      // Fire-and-forget queue push - do not await in the response path
      // We push synchronously to Redis pipeline which is very fast
      try {
        await queueLogs(logs as InferenceLog[]);
      } catch (err) {
        fastify.log.error({ err }, 'Failed to queue logs to Redis');
        return reply.status(500).send({ error: 'Failed to queue logs' });
      }

      return reply.send({ received: logs.length, status: 'queued' });
    }
  );

  // GET /ingest/health
  fastify.get(
    '/ingest/health',
    {
      schema: {
        tags: ['ingest'],
      },
    },
    async (_request: FastifyRequest, reply: FastifyReply) => {
      const queueDepth = await getQueueDepth();
      return reply.send({ status: 'ok', queueDepth });
    }
  );
}
