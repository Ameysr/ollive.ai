import Fastify from 'fastify';
import { validateConfig, config } from './config';
import { runMigrations, closePool } from './db/postgres';
import { initClickHouse, closeClickHouse } from './db/clickhouse';
import { getRedis, closeRedis } from './db/redis';
import { corsPlugin } from './plugins/cors';
import { swaggerPlugin } from './plugins/swagger';
import { conversationsRoutes } from './routes/conversations';
import { chatRoutes } from './routes/chat';
import { ingestRoutes } from './routes/ingest';
import { IngestionWorker } from './workers/ingestion.worker';
import { destroyWrappers } from './services/chat.service';

async function bootstrap(): Promise<void> {
  // Validate configuration before anything else
  validateConfig();

  const fastify = Fastify({
    logger: {
      level: process.env['LOG_LEVEL'] ?? 'info',
      transport:
        process.env['NODE_ENV'] !== 'production'
          ? { target: 'pino-pretty', options: { colorize: true } }
          : undefined,
    },
  });

  // Register plugins
  await fastify.register(corsPlugin);
  await fastify.register(swaggerPlugin);

  // Register routes
  await fastify.register(conversationsRoutes);
  await fastify.register(chatRoutes);
  await fastify.register(ingestRoutes);

  // Health check
  fastify.get('/health', async () => ({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  }));

  // Initialize databases
  fastify.log.info('Running database migrations...');
  await runMigrations();
  fastify.log.info('Migrations complete');

  fastify.log.info('Initializing ClickHouse...');
  await initClickHouse();
  fastify.log.info('ClickHouse ready');

  // Verify Redis connection
  const redis = getRedis();
  await redis.ping();
  fastify.log.info('Redis connected');

  // Start ingestion worker
  const worker = new IngestionWorker();
  await worker.start();
  fastify.log.info('Ingestion worker started');

  // Graceful shutdown handler
  let isShuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (isShuttingDown) return;
    isShuttingDown = true;

    fastify.log.info(`Received ${signal}, shutting down gracefully...`);

    try {
      // Stop accepting new requests
      await fastify.close();
      // Drain SDK log queues
      destroyWrappers();
      // Stop ingestion worker (waits for current batch)
      await worker.stop();
      // Close DB connections
      await closePool();
      await closeClickHouse();
      await closeRedis();
      fastify.log.info('Shutdown complete');
      process.exit(0);
    } catch (err) {
      fastify.log.error('Error during shutdown:', err);
      process.exit(1);
    }
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));

  // Start server
  await fastify.listen({
    port: config.api.port,
    host: config.api.host,
  });

  fastify.log.info(`Server listening on ${config.api.host}:${config.api.port}`);
  fastify.log.info(`Swagger docs: http://localhost:${config.api.port}/docs`);
}

bootstrap().catch((err) => {
  console.error('Fatal error during startup:', err);
  process.exit(1);
});
