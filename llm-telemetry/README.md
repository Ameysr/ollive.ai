# LLM Telemetry

A production-grade LLM Inference Logging and Ingestion System. Wraps any LLM provider (Anthropic, OpenAI) with automatic telemetry capture, PII redaction, async log ingestion, and real-time Grafana dashboards.

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                         Browser / Client                            │
│                    Next.js 14 (port 3000)                           │
└────────────────────────────┬────────────────────────────────────────┘
                             │ HTTP / SSE
                             ▼
┌─────────────────────────────────────────────────────────────────────┐
│                      Fastify API (port 3001)                        │
│                                                                     │
│  POST /chat          GET /chat/:id/stream    GET /conversations     │
│  POST /conversations DELETE /conversations  POST /ingest/batch      │
│                                                                     │
│  ┌──────────────┐   ┌──────────────────┐   ┌──────────────────┐   │
│  │ LLMWrapper   │   │ ConversationSvc   │   │  IngestService   │   │
│  │ (SDK)        │   │ (Postgres CRUD)   │   │  (Redis push)    │   │
│  └──────┬───────┘   └────────┬─────────┘   └────────┬─────────┘   │
│         │                    │                       │             │
└─────────┼────────────────────┼───────────────────────┼─────────────┘
          │                    │                       │
          │ LLM API calls      │ SQL queries           │ XADD
          ▼                    ▼                       ▼
┌──────────────────┐  ┌────────────────┐  ┌───────────────────────┐
│  Anthropic /     │  │  PostgreSQL 16  │  │     Redis 7           │
│  OpenAI APIs     │  │  (port 5432)    │  │  inference_logs_stream│
└──────────────────┘  │                │  └───────────┬───────────┘
                      │  - users        │              │ XREADGROUP
                      │  - conversations│              ▼
                      │  - messages     │  ┌───────────────────────┐
                      └────────────────┘  │  IngestionWorker       │
                                          │  (consumer group)      │
                                          │  bulk insert batches   │
                                          └───────────┬───────────┘
                                                      │ INSERT
                                                      ▼
                                          ┌───────────────────────┐
                                          │    ClickHouse 24       │
                                          │    inference_logs      │
                                          │    (port 8123)         │
                                          └───────────┬───────────┘
                                                      │
                                                      ▼
                                          ┌───────────────────────┐
                                          │    Grafana 10          │
                                          │    (port 3002)         │
                                          │    8 dashboard panels  │
                                          └───────────────────────┘

SDK Log Flow (async, fire-and-forget):
  LLMWrapper.chat() → AsyncLogQueue.push() → [500ms timer or 50 batch]
  → POST /ingest/batch → Redis XADD → IngestionWorker → ClickHouse
  Total async lag: ~1-2 seconds. Zero impact on inference latency.
```

## Quick Start

### Prerequisites
- Docker and Docker Compose
- API keys for Anthropic and/or OpenAI

### 1. Clone and configure

```bash
git clone <repo-url>
cd llm-telemetry
cp .env.example .env
```

Edit `.env` and fill in your API keys:
```
ANTHROPIC_API_KEY=sk-ant-...
OPENAI_API_KEY=sk-...
```

### 2. Start everything

```bash
docker compose up --build
```

This starts all 6 services. First build takes ~3-4 minutes.

### 3. Open the apps

| Service | URL | Credentials |
|---------|-----|-------------|
| Chat UI | http://localhost:3000 | — |
| API + Swagger | http://localhost:3001/docs | — |
| Grafana | http://localhost:3002 | admin / admin |
| ClickHouse HTTP | http://localhost:8123 | — |

### 4. Send your first message

1. Open http://localhost:3000
2. Click **New Chat** in the sidebar
3. Type a message and press Enter
4. Watch logs appear in Grafana within ~2 seconds

---

## Schema Design Decisions

### PostgreSQL for conversations and messages
Conversations and messages are relational, mutable data. They need ACID transactions (e.g., saving a message and updating `message_count` atomically), foreign key constraints, and efficient range queries by `conversation_id`. PostgreSQL is the right tool — it handles all of this natively with a simple connection pool.

### ClickHouse for inference logs
Inference logs are append-only and analytical. Every query is an aggregation: count requests per minute, average latency by model, P95 over time. ClickHouse's columnar storage and MergeTree engine make these queries 10-100x faster than PostgreSQL at scale. The `LowCardinality` type on `provider` and `model` further reduces storage and speeds up GROUP BY. The 90-day TTL keeps storage bounded automatically.

### Redis Streams over Kafka
Redis Streams provide consumer groups, message acknowledgment, and at-least-once delivery — the same guarantees Kafka provides for this use case. At under 10k RPM, Redis is simpler to operate (no ZooKeeper, no broker configuration), already in the stack for caching, and has sub-millisecond XADD latency. Kafka becomes the right choice above ~50k RPM or when you need multi-datacenter replication.

### inputPreview / outputPreview (200 chars, not full content)
Storing full prompts and completions in ClickHouse would be expensive and a PII liability. The 200-character preview gives enough context for debugging without storing sensitive user data. Full content lives in PostgreSQL `messages` where it belongs, with proper access controls.

---

## Ingestion Flow

```
1. App calls LLMWrapper.chat() or LLMWrapper.chatStream()
2. Provider makes the actual LLM API call
3. On response, SDK builds InferenceLog with timing, token counts, cost estimate
4. PII redaction runs on inputPreview and outputPreview (first pass)
5. AsyncLogQueue.push(log) — non-blocking, returns immediately
6. Queue flushes to POST /ingest/batch every 500ms (or when 50 logs accumulate)
7. /ingest/batch validates the payload, runs PII redaction again (second pass)
8. Redis XADD pushes each log to inference_logs_stream — responds in <10ms
9. IngestionWorker (XREADGROUP) reads batches of 100 messages
10. Bulk INSERT into ClickHouse inference_logs table
11. XACK all message IDs after successful insert
```

**Total async lag:** ~1-2 seconds from inference to ClickHouse.
**Impact on inference latency:** Zero — steps 4-11 are fully async.

---

## Tradeoffs Made

| Decision | Rationale |
|----------|-----------|
| Redis Streams instead of Kafka | Simpler ops, adequate for <10k RPM, already in stack |
| No authentication | Would add JWT + `@fastify/jwt` in production |
| 90-day TTL on ClickHouse logs | Adjust based on storage budget and compliance requirements |
| Polling on conversation list (30s) | Simpler than WebSocket; acceptable UX for this use case |
| inputPreview capped at 200 chars | Storage cost vs. debuggability tradeoff |
| Singleton LLMWrapper per provider | Shared AsyncLogQueue means fewer HTTP connections to /ingest |
| PII redaction runs twice | Defense in depth: SDK + ingest route both redact |

---

## What I Would Improve

**Security**
- Add JWT authentication with `@fastify/jwt` and refresh token rotation
- Rate limiting per user with Redis (`@fastify/rate-limit`)
- API key management for SDK clients

**Scale**
- Replace Redis Streams with Kafka for >10k RPM
- Kubernetes Helm chart with HPA on the ingestion worker
- Read replicas for PostgreSQL

**Observability**
- Prometheus metrics endpoint (`/metrics`) with `prom-client`
- Grafana alerting rules: error rate >5%, P95 latency >10s, cost >$X/day
- Distributed tracing with OpenTelemetry

**Features**
- Semantic caching with `pgvector` (skip LLM call for similar prompts)
- Automated evals pipeline (LLM-as-judge scoring)
- Cost budget alerts when `estimated_cost_usd` exceeds threshold
- Conversation export (JSON, Markdown)
- Multi-tenant support with organization isolation

---

## Development (without Docker)

```bash
# Install dependencies
npm install

# Start infrastructure only
docker compose up postgres clickhouse redis -d

# Copy and fill env
cp .env.example .env

# Build SDK first (API depends on it)
npm run build:sdk

# Start API in dev mode
npm run dev --workspace=apps/api

# Start web in dev mode
npm run dev --workspace=apps/web
```

---

## Project Structure

```
llm-telemetry/
├── docker-compose.yml          # One-command startup
├── .env.example                # Environment template
├── packages/
│   └── sdk/                    # Publishable npm package
│       └── src/
│           ├── wrapper.ts      # LLMWrapper — main entry point
│           ├── providers/      # Anthropic + OpenAI implementations
│           ├── queue.ts        # Async fire-and-forget log queue
│           ├── pii.ts          # PII redaction (email, phone, SSN, CC, API keys)
│           └── types.ts        # Shared TypeScript interfaces
└── apps/
    ├── api/                    # Fastify backend
    │   └── src/
    │       ├── routes/         # chat, conversations, ingest
    │       ├── services/       # Business logic
    │       ├── workers/        # Redis Streams consumer
    │       ├── db/             # Postgres, ClickHouse, Redis clients + migrations
    │       └── plugins/        # CORS, Swagger
    └── web/                    # Next.js 14 frontend
        └── src/
            ├── app/            # App Router pages
            ├── components/     # ChatWindow, ConversationList, etc.
            ├── hooks/          # useChat, useConversations
            └── lib/            # Typed API client
```
