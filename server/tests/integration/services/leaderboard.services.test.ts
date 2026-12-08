import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { DbHandles } from '../../../src/db/pool.js';
import { PlayerRepository } from '../../../src/repositories/player.repository.js';
import { RatingRepository } from '../../../src/repositories/rating.repository.js';
import { LeaderboardRepresenter } from '../../../src/representers/leaderboard.representer.js';
import { LeaderboardService } from '../../../src/services/leaderboard.service.js';
import { createReadinessGuard } from '../../../src/services/readiness.js';
import { createTestDb, hasTestDatabase } from '../../helpers/test-db.js';

describe.skipIf(!hasTestDatabase)('leaderboard (integration)', () => {
  let handles: DbHandles;

  beforeAll(async () => {
    handles = await createTestDb();
  });

  afterAll(async () => {
    await handles.pool.end();
  });

  async function ranked(nickname: string, rating: number, games: number, wins: number) {
    const players = new PlayerRepository(handles.db);
    const player = await players.createAccount(nickname, `test:${nickname}:${String(Date.now())}`);
    await new RatingRepository(handles.db).ensure(player.uid);
    await handles.db
      .updateTable('player_ratings')
      .set({ rating, games, wins })
      .where('player_uid', '=', player.uid)
      .execute();
    return player;
  }

  it('orders by rating, shares ranks on ties, and places the viewer outside the top', async () => {
    // far above anything other tests create, so these are the top rows
    const first = await ranked('Top', 9500, 10, 9);
    const tieA = await ranked('TieA', 9400, 4, 2);
    const tieB = await ranked('TieB', 9400, 3, 1);
    const unranked = await ranked('NoGames', 9900, 0, 0);
    const viewer = await ranked('Viewer', 9000, 5, 1);
    const service = new LeaderboardService({
      ratings: new RatingRepository(handles.db),
      readiness: createReadinessGuard(() => true),
      db: handles.db,
    });

    const board = await service.get(3, viewer);
    expect(board.top.map((r) => r.nickname)).toEqual([
      'Top',
      ...[tieA, tieB].sort((a, b) => a.uid.localeCompare(b.uid)).map((p) => p.nickname),
    ]);
    expect(board.top.map((r) => r.rank)).toEqual([1, 2, 2]);
    expect(board.top.some((r) => r.playerUid === unranked.uid)).toBe(false);
    expect(board.me).toEqual({ rank: 4, rating: 9000, games: 5, wins: 1 });

    const body = LeaderboardRepresenter.body(board);
    expect(body.top[0]).toEqual({
      rank: 1,
      nickname: 'Top',
      rating: 9500,
      games: 10,
      winRate: 90,
      you: false,
    });
    expect(body.me).toEqual({ rank: 4, rating: 9000, games: 5, winRate: 20 });
    expect(JSON.stringify(body)).not.toContain(first.uid);

    const asTop = LeaderboardRepresenter.body(await service.get(3, first));
    expect(asTop.top[0]?.you).toBe(true);
    expect(asTop.me?.rank).toBe(1);

    expect((await service.get(3, null)).me).toBeNull();
  });
});
