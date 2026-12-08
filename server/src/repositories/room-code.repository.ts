import { generateRoomCode } from '../utils/crypto.js';

import type { Executor } from './executor.js';

const MAX_CODE_ATTEMPTS = 20;

/** Short codes of active games. A small hot table; codes are freed when a game ends. */
export class RoomCodeRepository {
  /** Reserves a unique random code for the game (retries on collision). */
  async reserve(db: Executor, gameUid: string): Promise<string> {
    for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt++) {
      const code = generateRoomCode();
      const row = await db
        .insertInto('room_codes')
        .values({ code, game_uid: gameUid })
        .onConflict((oc) => oc.column('code').doNothing())
        .returning('code')
        .executeTakeFirst();
      if (row) return row.code;
    }
    throw new Error('Could not reserve a unique room code');
  }

  async resolve(db: Executor, code: string): Promise<string | null> {
    const row = await db
      .selectFrom('room_codes')
      .select('game_uid')
      .where('code', '=', code)
      .executeTakeFirst();
    return row?.game_uid ?? null;
  }

  async findByGame(db: Executor, gameUid: string): Promise<string | null> {
    const row = await db
      .selectFrom('room_codes')
      .select('code')
      .where('game_uid', '=', gameUid)
      .executeTakeFirst();
    return row?.code ?? null;
  }

  /** Frees the code of a finished game. The only deletes in the schema, on this small table. */
  async release(db: Executor, gameUid: string): Promise<void> {
    await db.deleteFrom('room_codes').where('game_uid', '=', gameUid).execute();
  }
}
