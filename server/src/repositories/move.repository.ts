import type { Seat } from '../models/game.model.js';
import type { ShotResult } from '../models/shot.model.js';

import type { Executor } from './executor.js';

export interface MoveRecord {
  gameUid: string;
  seq: number;
  seat: Seat;
  x: number;
  y: number;
  result: ShotResult;
}

/** Append-only game history: one row per shot, never updated or deleted. */
export class MoveRepository {
  async append(db: Executor, move: MoveRecord): Promise<void> {
    await db
      .insertInto('moves')
      .values({
        game_uid: move.gameUid,
        seq: move.seq,
        seat: move.seat,
        x: move.x,
        y: move.y,
        result: move.result,
      })
      .execute();
  }

  async listByGame(db: Executor, gameUid: string): Promise<MoveRecord[]> {
    const rows = await db
      .selectFrom('moves')
      .select(['game_uid', 'seq', 'seat', 'x', 'y', 'result'])
      .where('game_uid', '=', gameUid)
      .orderBy('seq')
      .execute();
    return rows.map((row) => ({
      gameUid: row.game_uid,
      seq: row.seq,
      seat: row.seat === 2 ? 2 : 1,
      x: row.x,
      y: row.y,
      result: row.result,
    }));
  }
}
