import { sql } from 'kysely';

import type { Db } from '../db/pool.js';

/** Tables partitioned by month on a UUID v7 key. */
export const PARTITIONED_TABLES = ['games', 'game_players', 'moves', 'rating_changes'] as const;
export type PartitionedTable = (typeof PARTITIONED_TABLES)[number];

/** Per-table storage options applied to every new partition. */
const PARTITION_OPTIONS: Partial<Record<PartitionedTable, string>> = {
  // append-only history: vacuum after inserts so the visibility map stays fresh
  moves: 'autovacuum_vacuum_insert_scale_factor = 0.05',
};

/** UTC month start. */
export interface Month {
  year: number;
  month: number; // 1..12
}

export function partitionName(table: PartitionedTable, { year, month }: Month): string {
  return `${table}_p${year}_${String(month).padStart(2, '0')}`;
}

function monthStartIso({ year, month }: Month): string {
  return `${year}-${String(month).padStart(2, '0')}-01T00:00:00Z`;
}

export function addMonths({ year, month }: Month, delta: number): Month {
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/** DDL and catalog queries for partition maintenance. */
export class PartitionRepository {
  constructor(private readonly db: Db) {}

  /** Creates the month's partition if it does not exist yet. Idempotent. */
  async ensureMonthlyPartition(table: PartitionedTable, month: Month): Promise<void> {
    const name = partitionName(table, month);
    const from = monthStartIso(month);
    const to = monthStartIso(addMonths(month, 1));
    const options = PARTITION_OPTIONS[table];
    // DDL can't take bind parameters: values are generated here, never user input.
    await sql`
      CREATE TABLE IF NOT EXISTS ${sql.table(name)} PARTITION OF ${sql.table(table)}
        FOR VALUES FROM (uuid7_bound(${sql.lit(from)}::timestamptz))
                   TO (uuid7_bound(${sql.lit(to)}::timestamptz))
        ${options ? sql.raw(`WITH (${options})`) : sql``}
    `.execute(this.db);
  }

  /** Whether the partition table exists. */
  async exists(name: string): Promise<boolean> {
    const result = await sql<{ exists: boolean }>`
      SELECT to_regclass(${name}) IS NOT NULL AS exists
    `.execute(this.db);
    return result.rows[0]?.exists ?? false;
  }

  /** Row count of the DEFAULT partition; anything above 0 means maintenance fell behind. */
  async countDefaultRows(table: PartitionedTable): Promise<number> {
    const result = await sql<{ count: string }>`
      SELECT count(*) AS count FROM ${sql.table(`${table}_default`)}
    `.execute(this.db);
    return Number(result.rows[0]?.count ?? 0);
  }

  /** Freezes a closed (read-only) month so autovacuum never needs to rescan it. Runs outside transactions. */
  async vacuumFreeze(name: string): Promise<void> {
    await sql`VACUUM (FREEZE, ANALYZE) ${sql.table(name)}`.execute(this.db);
  }

  /**
   * Runs `fn` while holding a session-level advisory lock, so only one server instance
   * does maintenance at a time. Returns false if another instance holds the lock.
   */
  async withAdvisoryLock(key: number, fn: () => Promise<void>): Promise<boolean> {
    return this.db.connection().execute(async (connection) => {
      const locked = await sql<{ locked: boolean }>`
        SELECT pg_try_advisory_lock(${key}) AS locked
      `.execute(connection);
      if (!locked.rows[0]?.locked) return false;
      try {
        await fn();
        return true;
      } finally {
        await sql`SELECT pg_advisory_unlock(${key})`.execute(connection);
      }
    });
  }
}
