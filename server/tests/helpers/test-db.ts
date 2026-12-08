import { Migrator, NO_MIGRATIONS } from 'kysely/migration';

import { migrateToLatest } from '../../src/db/migrate.js';
import * as m0001 from '../../src/db/migrations/0001_init.js';
import * as m0002 from '../../src/db/migrations/0002_accounts_rating.js';
import { createDb, type DbHandles } from '../../src/db/pool.js';

import { testLogger } from './test-logger.js';

export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;

/** Integration tests run only when a test database is configured. */
export const hasTestDatabase = TEST_DATABASE_URL !== undefined && TEST_DATABASE_URL !== '';

/**
 * Connects to the test database and rebuilds the schema from scratch using the
 * migrations' own `down` steps (no DROP ... CASCADE).
 */
export async function createTestDb(): Promise<DbHandles> {
  if (!TEST_DATABASE_URL) throw new Error('TEST_DATABASE_URL is not set');
  const handles = createDb(
    {
      DATABASE_URL: TEST_DATABASE_URL,
      DB_POOL_MAX: 5,
      DB_POOL_IDLE_TIMEOUT_MS: 1_000,
      DB_POOL_CONNECTION_TIMEOUT_MS: 5_000,
    },
    testLogger(),
  );
  const migrator = new Migrator({
    db: handles.db,
    provider: {
      getMigrations: () => Promise.resolve({ '0001_init': m0001, '0002_accounts_rating': m0002 }),
    },
  });
  const { error } = await migrator.migrateTo(NO_MIGRATIONS);
  if (error) throw error instanceof Error ? error : new Error('Reset failed');
  await migrateToLatest(handles.db, testLogger());
  return handles;
}
