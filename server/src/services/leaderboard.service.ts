import type { Player } from '../models/player.model.js';
import type { Executor } from '../repositories/executor.js';
import type { LeaderboardRow, RatingRepository } from '../repositories/rating.repository.js';

import type { ReadinessGuard } from './readiness.js';

export interface Leaderboard {
  top: LeaderboardRow[];
  /** The viewing account's place; null for guests and accounts without rated games. */
  me: { rank: number; rating: number; games: number; wins: number } | null;
  viewerUid: string | null;
}

/** Ranking of accounts by Elo rating. */
export class LeaderboardService {
  constructor(
    private readonly deps: { ratings: RatingRepository; readiness: ReadinessGuard; db: Executor },
  ) {}

  async get(limit: number, viewer: Player | null): Promise<Leaderboard> {
    this.deps.readiness.assertReady();
    const { ratings, db } = this.deps;
    const top = await ratings.top(db, limit);
    let me: Leaderboard['me'] = null;
    if (viewer?.kind === 'account') {
      const own = await ratings.find(viewer.uid, db);
      if (own && own.games > 0) {
        const listed = top.find((row) => row.playerUid === viewer.uid);
        me = {
          rank: listed?.rank ?? (await ratings.rankOf(db, own.rating)),
          rating: own.rating,
          games: own.games,
          wins: own.wins,
        };
      }
    }
    return { top, me, viewerUid: viewer?.uid ?? null };
  }
}
