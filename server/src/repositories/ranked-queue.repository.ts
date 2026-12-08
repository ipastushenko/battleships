import type { QueueEntry } from '../game/rating/matchmaking.js';

import type { Executor } from './executor.js';

/** Players searching for a ranked match. A small, hot table. */
export class RankedQueueRepository {
  /** Adds the player, or keeps their place if they are already queued. */
  async join(db: Executor, playerUid: string, rating: number): Promise<QueueEntry> {
    await db
      .insertInto('ranked_queue')
      .values({ player_uid: playerUid, rating })
      .onConflict((oc) => oc.column('player_uid').doNothing())
      .execute();
    const row = await db
      .selectFrom('ranked_queue')
      .select(['player_uid', 'rating', 'joined_at'])
      .where('player_uid', '=', playerUid)
      .executeTakeFirstOrThrow();
    return { playerUid: row.player_uid, rating: row.rating, joinedAt: row.joined_at };
  }

  /** Returns true if the player was queued. */
  async leave(db: Executor, playerUid: string): Promise<boolean> {
    const result = await db
      .deleteFrom('ranked_queue')
      .where('player_uid', '=', playerUid)
      .executeTakeFirst();
    return result.numDeletedRows > 0n;
  }

  async removeMany(db: Executor, playerUids: readonly string[]): Promise<void> {
    if (playerUids.length === 0) return;
    await db
      .deleteFrom('ranked_queue')
      .where('player_uid', 'in', [...playerUids])
      .execute();
  }

  /** Empties the queue (server start: nobody is connected yet; clients search again). */
  async clear(db: Executor): Promise<void> {
    await db.deleteFrom('ranked_queue').execute();
  }

  async list(db: Executor): Promise<QueueEntry[]> {
    const rows = await db
      .selectFrom('ranked_queue')
      .select(['player_uid', 'rating', 'joined_at'])
      .orderBy('joined_at')
      .execute();
    return rows.map((row) => ({
      playerUid: row.player_uid,
      rating: row.rating,
      joinedAt: row.joined_at,
    }));
  }
}
