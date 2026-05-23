import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import {
  listConversations,
  getConversationById,
  createConversation,
  cancelConversation,
  resumeConversation,
} from '../services/conversation.service';

const ListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
  status: z.enum(['active', 'cancelled', 'archived']).optional(),
});

const CreateBodySchema = z.object({
  provider: z.enum(['anthropic', 'openai']),
  model: z.string().min(1).max(100),
  title: z.string().max(500).optional(),
  userId: z.string().uuid().optional(),
});

const IdParamSchema = z.object({
  id: z.string().uuid(),
});

export async function conversationsRoutes(fastify: FastifyInstance): Promise<void> {
  // GET /conversations
  fastify.get(
    '/conversations',
    {
      schema: {
        tags: ['conversations'],
        querystring: {
          type: 'object',
          properties: {
            limit: { type: 'number' },
            offset: { type: 'number' },
            status: { type: 'string', enum: ['active', 'cancelled', 'archived'] },
          },
        },
      },
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const parsed = ListQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid query parameters', details: parsed.error.flatten() });
      }

      const { limit, offset, status } = parsed.data;
      const result = await listConversations(limit, offset, status);
      return reply.send(result);
    }
  );

  // GET /conversations/:id
  fastify.get(
    '/conversations/:id',
    {
      schema: {
        tags: ['conversations'],
        params: { type: 'object', properties: { id: { type: 'string' } } },
      },
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const parsed = IdParamSchema.safeParse(request.params);
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid conversation ID' });
      }

      const conversation = await getConversationById(parsed.data.id);
      if (!conversation) {
        return reply.status(404).send({ error: 'Conversation not found' });
      }

      return reply.send(conversation);
    }
  );

  // POST /conversations
  fastify.post(
    '/conversations',
    {
      schema: {
        tags: ['conversations'],
        body: {
          type: 'object',
          required: ['provider', 'model'],
          properties: {
            provider: { type: 'string' },
            model: { type: 'string' },
            title: { type: 'string' },
            userId: { type: 'string' },
          },
        },
      },
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const parsed = CreateBodySchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid request body', details: parsed.error.flatten() });
      }

      const conversation = await createConversation(parsed.data);
      return reply.status(201).send(conversation);
    }
  );

  // DELETE /conversations/:id
  fastify.delete(
    '/conversations/:id',
    {
      schema: {
        tags: ['conversations'],
        params: { type: 'object', properties: { id: { type: 'string' } } },
      },
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const parsed = IdParamSchema.safeParse(request.params);
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid conversation ID' });
      }

      const result = await cancelConversation(parsed.data.id);
      if (!result) {
        return reply.status(404).send({ error: 'Conversation not found' });
      }

      return reply.send({ success: true });
    }
  );

  // POST /conversations/:id/resume
  fastify.post(
    '/conversations/:id/resume',
    {
      schema: {
        tags: ['conversations'],
        params: { type: 'object', properties: { id: { type: 'string' } } },
      },
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const parsed = IdParamSchema.safeParse(request.params);
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Invalid conversation ID' });
      }

      const result = await resumeConversation(parsed.data.id);
      if (!result) {
        return reply.status(404).send({ error: 'Conversation not found or not in cancelled state' });
      }

      return reply.send(result);
    }
  );
}
