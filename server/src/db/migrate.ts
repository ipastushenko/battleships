import type { Kysely } from 'kysely';
import { Migrator, type Migration } from 'kysely/migration';

import type { Logger } from '../logger.js';

import * as m0001 from './migrations/0001_init.js';
import * as m0002 from './migrations/0002_accounts_rating.js';
import type { Database } from './schema.js';

/** All migrations, in order. Listed explicitly so they work the same from src/ and dist/. */
const MIGRATIONS: Record<string, Migration> = {
  '0001_init': m0001,
  '0002_accounts_rating': m0002,
};

/** Applies all pending migrations. Throws if any migration fails. */
export async function migrateToLatest(db: Kysely<Database>, logger: Logger): Promise<void> {
  const migrator = new Migrator({
    db,
    provider: { getMigrations: () => Promise.resolve(MIGRATIONS) },
  });
  const { error, results } = await migrator.migrateToLatest();
  for (const result of results ?? []) {
    if (result.status === 'Success') {
      logger.info({ migration: result.migrationName }, 'Migration applied');
    } else if (result.status === 'Error') {
      logger.error({ migration: result.migrationName }, 'Migration failed');
    }
  }
  if (error) throw error instanceof Error ? error : new Error('Migration failed');
}
