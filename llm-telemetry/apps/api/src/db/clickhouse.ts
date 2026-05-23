import { createClient, ClickHouseClient } from '@clickhouse/client';
import { config } from '../config';

let client: ClickHouseClient | null = null;

export function getClickHouseClient(): ClickHouseClient {
  if (!client) {
    client = createClient({
      host: `http://${config.clickhouse.host}:${config.clickhouse.port}`,
      database: config.clickhouse.database,
      username: config.clickhouse.username,
      password: config.clickhouse.password,
      clickhouse_settings: {
        async_insert: 1,
        wait_for_async_insert: 0,
      },
    });
  }
  return client;
}

export async function initClickHouse(): Promise<void> {
  const ch = getClickHouseClient();

  // Create inference_logs table
  await ch.exec({
    query: `
      CREATE TABLE IF NOT EXISTS inference_logs (
        log_id String,
        session_id String,
        conversation_id String,
        user_id String,
        provider LowCardinality(String),
        model LowCardinality(String),
        input_tokens UInt32,
        output_tokens UInt32,
        total_tokens UInt32,
        latency_ms UInt32,
        time_to_first_token_ms UInt32 DEFAULT 0,
        status LowCardinality(String),
        error_code String DEFAULT '',
        error_message String DEFAULT '',
        input_preview String,
        output_preview String,
        finish_reason String DEFAULT '',
        estimated_cost_usd Float64 DEFAULT 0,
        request_timestamp DateTime64(3, 'UTC'),
        response_timestamp DateTime64(3, 'UTC'),
        ingested_at DateTime64(3, 'UTC') DEFAULT now64()
      )
      ENGINE = MergeTree()
      PARTITION BY toYYYYMM(request_timestamp)
      ORDER BY (provider, model, request_timestamp)
      TTL request_timestamp + INTERVAL 90 DAY
    `,
  });

  console.log('[ClickHouse] inference_logs table ready');

  // Create materialized view for hourly aggregates
  await ch.exec({
    query: `
      CREATE MATERIALIZED VIEW IF NOT EXISTS inference_hourly_stats
      ENGINE = SummingMergeTree()
      ORDER BY (hour, provider, model)
      AS SELECT
        toStartOfHour(request_timestamp) AS hour,
        provider,
        model,
        count() AS request_count,
        sum(input_tokens) AS total_input_tokens,
        sum(output_tokens) AS total_output_tokens,
        avg(latency_ms) AS avg_latency_ms,
        quantile(0.95)(latency_ms) AS p95_latency_ms,
        sum(estimated_cost_usd) AS total_cost_usd,
        countIf(status = 'error') AS error_count
      FROM inference_logs
      GROUP BY hour, provider, model
    `,
  });

  console.log('[ClickHouse] inference_hourly_stats materialized view ready');
}

export interface ClickHouseInferenceLog {
  log_id: string;
  session_id: string;
  conversation_id: string;
  user_id: string;
  provider: string;
  model: string;
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
  latency_ms: number;
  time_to_first_token_ms: number;
  status: string;
  error_code: string;
  error_message: string;
  input_preview: string;
  output_preview: string;
  finish_reason: string;
  estimated_cost_usd: number;
  request_timestamp: string;
  response_timestamp: string;
}

export async function insertInferenceLogs(
  logs: ClickHouseInferenceLog[]
): Promise<void> {
  if (logs.length === 0) return;

  const ch = getClickHouseClient();
  await ch.insert({
    table: 'inference_logs',
    values: logs,
    format: 'JSONEachRow',
  });
}

export async function closeClickHouse(): Promise<void> {
  if (client) {
    await client.close();
    client = null;
  }
}
