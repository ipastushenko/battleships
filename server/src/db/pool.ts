import { Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';

import type { Env } from '../config/env.js';
import type { Logger } from '../logger.js';

import type { Database } from './schema.js';

export type Db = Kysely<Database>;

export interface DbHandles {
  pool: pg.Pool;
  db: Db;
}

/**
 * Creates the single shared connection pool of the process and the Kysely instance on top of it.
 * Creating the pool does not connect; connections are opened on first use.
 */
export function createDb(
  env: Pick<
    Env,
    'DATABASE_URL' | 'DB_POOL_MAX' | 'DB_POOL_IDLE_TIMEOUT_MS' | 'DB_POOL_CONNECTION_TIMEOUT_MS'
  >,
  logger: Logger,
): DbHandles {
  const pool = new pg.Pool({
    connectionString: env.DATABASE_URL,
    max: env.DB_POOL_MAX,
    idleTimeoutMillis: env.DB_POOL_IDLE_TIMEOUT_MS,
    connectionTimeoutMillis: env.DB_POOL_CONNECTION_TIMEOUT_MS,
    application_name: 'battleship-server',
  });
  // Errors on idle clients (e.g. the database restarted) must not crash the process.
  // The pool drops the broken client and opens a new one on the next query.
  pool.on('error', (error) => {
    logger.warn({ err: error }, 'Idle database connection error');
  });
  const db = new Kysely<Database>({ dialect: new PostgresDialect({ pool }) });
  return { pool, db };
}
