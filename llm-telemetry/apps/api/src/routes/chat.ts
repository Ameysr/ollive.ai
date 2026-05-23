import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { processChat, processChatStream } from '../services/chat.service';

const ChatBodySchema = z.object({
  conversationId: z.string().uuid(),
  message: z.string().min(1).max(32000),
  provider: z.enum(['anthropic', 'openai']).default('anthropic'),
  model: z.string().min(1).max(100).optional(),
});

const StreamQuerySchema = z.object({
  message: z.string().min(1).max(32000),
  provider: z.enum(['anthropic', 'openai']).default('anthropic'),
  model: z.string().min(1).max(100).optional(),
});

const ConversationIdParamSchema = z.object({
  conversationId: z.string().uuid(),
});

export async function chatRoutes(fastify: FastifyInstance): Promise<void> {
  // POST /chat
  fastify.post(
    '/chat',
    {
      schema: {
        tags: ['chat'],
        body: {
          type: 'object',
          required: ['conversationId', 'message'],
          properties: {
            conversationId: { type: 'string' },
            message: { type: 'string' },
            provider: { type: 'string', enum: ['anthropic', 'openai'] },
            model: { type: 'string' },
          },
        },
      },
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const parsed = ChatBodySchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request body', details: parsed.error.flatten() });
      }

      const { conversationId, message, provider, model } = parsed.data;

      try {
        const result = await processChat(conversationId, message, provider, model);
        return reply.send(result);
      } catch (err) {
        const error = err as Error & { statusCode?: number };
        const statusCode = error.statusCode ?? 500;
        return reply.status(statusCode).send({ error: error.message });
      }
    }
  );

  // GET /chat/:conversationId/stream
  fastify.get(
    '/chat/:conversationId/stream',
    {
      schema: {
        tags: ['chat'],
        params: { type: 'object', properties: { conversationId: { type: 'string' } } },
        querystring: {
          type: 'object',
          required: ['message'],
          properties: {
            message: { type: 'string' },
            provider: { type: 'string' },
            model: { type: 'string' },
          },
        },
      },
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const paramsParsed = ConversationIdParamSchema.safeParse(request.params);
      if (!paramsParsed.success) {
        return reply.status(400).send({ error: 'Invalid conversation ID' });
      }

      const queryParsed = StreamQuerySchema.safeParse(request.query);
      if (!queryParsed.success) {
        return reply.status(400).send({ error: 'Invalid query parameters', details: queryParsed.error.flatten() });
      }

      const { conversationId } = paramsParsed.data;
      const { message, provider, model } = queryParsed.data;

      // Set SSE headers
      reply.raw.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no',
      });

      try {
        for await (const event of processChatStream(conversationId, message, provider, model)) {
          if (event.done) {
            const payload = JSON.stringify({ chunk: '', done: true, usage: event.usage });
            reply.raw.write(`data: ${payload}\n\n`);
          } else {
            const payload = JSON.stringify({ chunk: event.chunk, done: false });
            reply.raw.write(`data: ${payload}\n\n`);
          }
        }
      } catch (err) {
        const error = err as Error;
        const payload = JSON.stringify({ error: error.message, done: true });
        reply.raw.write(`data: ${payload}\n\n`);
      } finally {
        reply.raw.end();
      }
    }
  );
}
