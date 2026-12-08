import type { Kysely, Transaction } from 'kysely';

import type { Database } from '../db/schema.js';

/**
 * Anything that can run queries: the shared pool-backed instance or an open transaction.
 * Repository methods accept it, so services decide about transactions.
 */
export type Executor = Kysely<Database> | Transaction<Database>;
