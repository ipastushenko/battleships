import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { DbHandles } from '../../../src/db/pool.js';
import {
  addMonths,
  PartitionRepository,
  partitionName,
} from '../../../src/repositories/partition.repository.js';
import { PartitionMaintenanceService } from '../../../src/services/partition-maintenance.service.js';
import { createTestDb, hasTestDatabase } from '../../helpers/test-db.js';
import { testLogger } from '../../helpers/test-logger.js';

describe.skipIf(!hasTestDatabase)('database schema (integration)', () => {
  let handles: DbHandles;

  beforeAll(async () => {
    handles = await createTestDb();
  });

  afterAll(async () => {
    await handles.pool.end();
  });

  it('generates time-ordered UUID v7 keys', async () => {
    const result = await sql<{ a: string; b: string }>`SELECT uuidv7() AS a, uuidv7() AS b`.execute(
      handles.db,
    );
    const row = result.rows[0]!;
    expect(row.a.charAt(14)).toBe('7');
    expect(row.a < row.b).toBe(true);
  });

  it('uuid7_bound orders UUIDs by creation time', async () => {
    const result = await sql<{ inside: boolean }>`
      SELECT uuidv7() >= uuid7_bound(now() - interval '1 minute')
         AND uuidv7() <  uuid7_bound(now() + interval '1 minute') AS inside
    `.execute(handles.db);
    expect(result.rows[0]?.inside).toBe(true);
  });

  it('creates monthly partitions ahead and routes new rows into the current month', async () => {
    const repo = new PartitionRepository(handles.db);
    const service = new PartitionMaintenanceService({ partitions: repo, logger: testLogger() });
    await service.runOnce();

    const current = new Date();
    const month = { year: current.getUTCFullYear(), month: current.getUTCMonth() + 1 };
    const name = partitionName('games', month);
    expect(await repo.exists(name)).toBe(true);
    expect(await repo.exists(partitionName('moves', addMonths(month, 3)))).toBe(true);

    const inserted = await sql<{ tableoid: string }>`
      INSERT INTO games (rules_version, creator_ip, state)
      VALUES (1, '127.0.0.1', '{}'::jsonb)
      RETURNING tableoid::regclass::text AS tableoid
    `.execute(handles.db);
    expect(inserted.rows[0]?.tableoid).toBe(name);
    expect(await repo.countDefaultRows('games')).toBe(0);
  });

  it('stores game state compressed with lz4', async () => {
    const result = await sql<{ compression: string }>`
      SELECT attcompression AS compression FROM pg_attribute
      WHERE attrelid = 'games'::regclass AND attname = 'state'
    `.execute(handles.db);
    expect(result.rows[0]?.compression).toBe('l');
  });

  it('has no ON DELETE CASCADE foreign keys', async () => {
    const result = await sql<{ count: string }>`
      SELECT count(*) AS count FROM pg_constraint WHERE contype = 'f' AND confdeltype = 'c'
    `.execute(handles.db);
    expect(Number(result.rows[0]?.count)).toBe(0);
  });
});
