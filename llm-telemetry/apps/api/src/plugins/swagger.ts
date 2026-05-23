import { FastifyInstance } from 'fastify';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';

export async function swaggerPlugin(fastify: FastifyInstance): Promise<void> {
  await fastify.register(swagger, {
    openapi: {
      info: {
        title: 'LLM Telemetry API',
        description: 'LLM Inference Logging and Ingestion System',
        version: '1.0.0',
      },
      tags: [
        { name: 'chat', description: 'Chat endpoints' },
        { name: 'conversations', description: 'Conversation management' },
        { name: 'ingest', description: 'Log ingestion endpoints' },
      ],
    },
  });

  await fastify.register(swaggerUi, {
    routePrefix: '/docs',
    uiConfig: {
      docExpansion: 'list',
      deepLinking: false,
    },
  });
}
