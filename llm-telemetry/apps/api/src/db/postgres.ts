import { Pool, PoolClient } from 'pg';
import { readFileSync, existsSync } from 'fs';
import { join } from 'path';
import { config } from '../config';

let pool: Pool | null = null;

export function getPool(): Pool {
  if (!pool) {
    pool = new Pool({
      host: config.postgres.host,
      port: config.postgres.port,
      database: config.postgres.database,
      user: config.postgres.user,
      password: config.postgres.password,
      max: config.postgres.max,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    });

    pool.on('error', (err) => {
      console.error('[Postgres] Unexpected pool error:', err);
    });
  }
  return pool;
}

export async function query<T extends Record<string, unknown>>(
  sql: string,
  params?: unknown[]
): Promise<T[]> {
  const result = await getPool().query<T>(sql, params);
  return result.rows;
}

export async function queryOne<T extends Record<string, unknown>>(
  sql: string,
  params?: unknown[]
): Promise<T | null> {
  const rows = await query<T>(sql, params);
  return rows[0] ?? null;
}

export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

function findMigrationsDir(): string {
  // Try several locations: compiled dist, source, and Docker-copied path
  const candidates = [
    join(__dirname, 'migrations'),
    join(__dirname, '..', '..', 'src', 'db', 'migrations'),
    join(process.cwd(), 'dist', 'db', 'migrations'),
    join(process.cwd(), 'src', 'db', 'migrations'),
  ];

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }

  throw new Error(
    `Could not find migrations directory. Tried:\n${candidates.join('\n')}`
  );
}

export async function runMigrations(): Promise<void> {
  const migrationsDir = findMigrationsDir();
  const migrationFiles = ['001_init.sql', '002_indexes.sql'];

  // Create migrations tracking table
  await query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename VARCHAR(255) PRIMARY KEY,
      applied_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  for (const filename of migrationFiles) {
    const alreadyApplied = await queryOne<{ filename: string }>(
      'SELECT filename FROM schema_migrations WHERE filename = $1',
      [filename]
    );

    if (alreadyApplied) {
      console.log(`[Migrations] Skipping ${filename} (already applied)`);
      continue;
    }

    const filePath = join(migrationsDir, filename);
    const sql = readFileSync(filePath, 'utf-8');

    await withTransaction(async (client) => {
      await client.query(sql);
      await client.query(
        'INSERT INTO schema_migrations (filename) VALUES ($1)',
        [filename]
      );
    });

    console.log(`[Migrations] Applied ${filename}`);
  }
}

export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
