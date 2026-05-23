function requireEnv(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

function optionalEnv(key: string, defaultValue: string): string {
  return process.env[key] ?? defaultValue;
}

function optionalEnvInt(key: string, defaultValue: number): number {
  const value = process.env[key];
  if (!value) return defaultValue;
  const parsed = parseInt(value, 10);
  if (isNaN(parsed)) return defaultValue;
  return parsed;
}

function optionalEnvBool(key: string, defaultValue: boolean): boolean {
  const value = process.env[key];
  if (!value) return defaultValue;
  return value.toLowerCase() === 'true';
}

export const config = {
  api: {
    port: optionalEnvInt('API_PORT', 3001),
    host: optionalEnv('API_HOST', '0.0.0.0'),
  },
  postgres: {
    host: optionalEnv('POSTGRES_HOST', 'localhost'),
    port: optionalEnvInt('POSTGRES_PORT', 5432),
    database: optionalEnv('POSTGRES_DB', 'llm_telemetry'),
    user: optionalEnv('POSTGRES_USER', 'postgres'),
    password: optionalEnv('POSTGRES_PASSWORD', 'postgres'),
    max: 10,
  },
  clickhouse: {
    host: optionalEnv('CLICKHOUSE_HOST', 'localhost'),
    port: optionalEnvInt('CLICKHOUSE_PORT', 8123),
    database: optionalEnv('CLICKHOUSE_DB', 'default'),
    username: optionalEnv('CLICKHOUSE_USER', 'default'),
    password: optionalEnv('CLICKHOUSE_PASSWORD', ''),
  },
  redis: {
    url: optionalEnv('REDIS_URL', 'redis://localhost:6379'),
  },
  llm: {
    anthropicApiKey: optionalEnv('ANTHROPIC_API_KEY', ''),
    openaiApiKey: optionalEnv('OPENAI_API_KEY', ''),
  },
  sdk: {
    ingestEndpoint: optionalEnv('INGEST_ENDPOINT', 'http://localhost:3001/ingest'),
    flushIntervalMs: optionalEnvInt('SDK_FLUSH_INTERVAL_MS', 500),
    maxBatchSize: optionalEnvInt('SDK_MAX_BATCH_SIZE', 50),
    enablePiiRedaction: optionalEnvBool('SDK_ENABLE_PII_REDACTION', true),
  },
} as const;

/**
 * Validates that all required configuration is present.
 * Call this at startup before initializing any services.
 */
export function validateConfig(): void {
  const errors: string[] = [];

  if (!config.postgres.host) errors.push('POSTGRES_HOST is required');
  if (!config.clickhouse.host) errors.push('CLICKHOUSE_HOST is required');
  if (!config.redis.url) errors.push('REDIS_URL is required');

  if (errors.length > 0) {
    throw new Error(`Configuration errors:\n${errors.join('\n')}`);
  }
}
