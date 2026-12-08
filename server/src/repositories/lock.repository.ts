import { sql } from 'kysely';

import type { Executor } from './executor.js';

/** Transaction-scoped advisory locks (released automatically on commit/rollback). */
export class LockRepository {
  async lockForTransaction(tx: Executor, key: string): Promise<void> {
    await sql`SELECT pg_advisory_xact_lock(hashtext(${key}))`.execute(tx);
  }
}
