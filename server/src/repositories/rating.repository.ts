import { sql } from 'kysely';

import type { Executor } from './executor.js';

export interface PlayerRating {
  playerUid: string;
  rating: number;
  games: number;
  wins: number;
}

export interface LeaderboardRow {
  playerUid: string;
  nickname: string;
  rank: number;
  rating: number;
  games: number;
  wins: number;
}

export interface RatingChange {
  playerUid: string;
  before: number;
  after: number;
}

/** Ratings of accounts and the per-game rating history. */
export class RatingRepository {
  constructor(private readonly db: Executor) {}

  /** Creates the rating row of a new account (no-op if it exists). */
  async ensure(playerUid: string, db: Executor = this.db): Promise<void> {
    await db
      .insertInto('player_ratings')
      .values({ player_uid: playerUid })
      .onConflict((oc) => oc.column('player_uid').doNothing())
      .execute();
  }

  async find(playerUid: string, db: Executor = this.db): Promise<PlayerRating | null> {
    const rows = await this.findMany([playerUid], db);
    return rows[0] ?? null;
  }

  /**
   * Ratings of several players. `forUpdate` locks the rows, always in uid order so two
   * games finishing at once can't deadlock.
   */
  async findMany(
    playerUids: readonly string[],
    db: Executor = this.db,
    options: { forUpdate?: boolean } = {},
  ): Promise<PlayerRating[]> {
    if (playerUids.length === 0) return [];
    let query = db
      .selectFrom('player_ratings')
      .select(['player_uid', 'rating', 'games', 'wins'])
      .where('player_uid', 'in', [...playerUids])
      .orderBy('player_uid');
    if (options.forUpdate) query = query.forUpdate();
    const rows = await query.execute();
    return rows.map((row) => ({
      playerUid: row.player_uid,
      rating: row.rating,
      games: row.games,
      wins: row.wins,
    }));
  }

  /**
   * Records a player's rating change for a game and updates their rating.
   * Returns false (and changes nothing) if this game was already applied to them.
   */
  async applyChange(
    db: Executor,
    input: { gameUid: string; playerUid: string; before: number; after: number; won: boolean },
  ): Promise<boolean> {
    const inserted = await db
      .insertInto('rating_changes')
      .values({
        game_uid: input.gameUid,
        player_uid: input.playerUid,
        rating_before: input.before,
        rating_after: input.after,
      })
      .onConflict((oc) => oc.columns(['game_uid', 'player_uid']).doNothing())
      .returning('player_uid')
      .executeTakeFirst();
    if (!inserted) return false;
    await db
      .updateTable('player_ratings')
      .set((eb) => ({
        rating: input.after,
        games: eb('games', '+', 1),
        wins: input.won ? eb('wins', '+', 1) : eb.ref('wins'),
        updated_at: new Date(),
      }))
      .where('player_uid', '=', input.playerUid)
      .execute();
    return true;
  }

  /**
   * The best rated players (at least one rated game). Equal ratings share a rank
   * ("1, 2, 2, 4"); ties are listed in a stable order. Uses the leaderboard index.
   */
  async top(db: Executor, limit: number): Promise<LeaderboardRow[]> {
    const rows = await db
      .selectFrom('player_ratings')
      .innerJoin('players', 'players.uid', 'player_ratings.player_uid')
      .select([
        'player_ratings.player_uid',
        'players.nickname',
        'player_ratings.rating',
        'player_ratings.games',
        'player_ratings.wins',
        sql<string>`rank() OVER (ORDER BY player_ratings.rating DESC)`.as('rank'),
      ])
      .where('player_ratings.games', '>', 0)
      .orderBy('player_ratings.rating', 'desc')
      .orderBy('player_ratings.player_uid')
      .limit(limit)
      .execute();
    return rows.map((row) => ({
      playerUid: row.player_uid,
      nickname: row.nickname,
      rank: Number(row.rank),
      rating: row.rating,
      games: row.games,
      wins: row.wins,
    }));
  }

  /** Rank of a rating among ranked players: 1 + how many are rated higher. */
  async rankOf(db: Executor, rating: number): Promise<number> {
    const row = await db
      .selectFrom('player_ratings')
      .select((eb) => eb.fn.countAll<string>().as('higher'))
      .where('games', '>', 0)
      .where('rating', '>', rating)
      .executeTakeFirstOrThrow();
    return Number(row.higher) + 1;
  }

  /** Rating changes recorded for a game (none unless it was rated and decided). */
  async findChanges(db: Executor, gameUid: string): Promise<RatingChange[]> {
    const rows = await db
      .selectFrom('rating_changes')
      .select(['player_uid', 'rating_before', 'rating_after'])
      .where('game_uid', '=', gameUid)
      .execute();
    return rows.map((row) => ({
      playerUid: row.player_uid,
      before: row.rating_before,
      after: row.rating_after,
    }));
  }
}
