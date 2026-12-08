import type { Seat } from '../models/game.model.js';
import type { Player } from '../models/player.model.js';

import type { Executor } from './executor.js';

export interface SeatPlayer {
  seat: Seat;
  player: Player;
}

function toSeat(value: number): Seat {
  if (value !== 1 && value !== 2) throw new Error(`Invalid seat ${value}`);
  return value;
}

/** Who sits where. Seat hashes (device-takeover secrets) never leave this file. */
export class GamePlayerRepository {
  async addSeat(
    db: Executor,
    input: { gameUid: string; seat: Seat; playerUid: string; seatHash: Buffer },
  ): Promise<void> {
    await db
      .insertInto('game_players')
      .values({
        game_uid: input.gameUid,
        seat: input.seat,
        player_uid: input.playerUid,
        seat_hash: input.seatHash,
      })
      .execute();
  }

  /** Human seats of a game with their players. */
  async listSeatPlayers(db: Executor, gameUid: string): Promise<SeatPlayer[]> {
    const rows = await db
      .selectFrom('game_players')
      .innerJoin('players', 'players.uid', 'game_players.player_uid')
      .select(['game_players.seat', 'players.uid', 'players.nickname', 'players.kind'])
      .where('game_players.game_uid', '=', gameUid)
      .orderBy('game_players.seat')
      .execute();
    return rows.map((row) => ({
      seat: toSeat(row.seat),
      player: { uid: row.uid, nickname: row.nickname, kind: row.kind },
    }));
  }

  async findSeatBySeatHash(db: Executor, gameUid: string, seatHash: Buffer): Promise<Seat | null> {
    const row = await db
      .selectFrom('game_players')
      .select('seat')
      .where('game_uid', '=', gameUid)
      .where('seat_hash', '=', seatHash)
      .executeTakeFirst();
    return row ? toSeat(row.seat) : null;
  }

  /** "Continue on another device": the seat now belongs to another player identity. */
  async reassignSeat(db: Executor, gameUid: string, seat: Seat, playerUid: string): Promise<void> {
    await db
      .updateTable('game_players')
      .set({ player_uid: playerUid })
      .where('game_uid', '=', gameUid)
      .where('seat', '=', seat)
      .execute();
  }

  async markFinished(db: Executor, gameUid: string): Promise<void> {
    await db
      .updateTable('game_players')
      .set({ is_finished: true })
      .where('game_uid', '=', gameUid)
      .execute();
  }

  /** Unfinished games of a player, newest first (small partial index). */
  async listActiveGameUids(db: Executor, playerUid: string): Promise<string[]> {
    const rows = await db
      .selectFrom('game_players')
      .select('game_uid')
      .where('player_uid', '=', playerUid)
      .where('is_finished', '=', false)
      .orderBy('game_uid', 'desc')
      .execute();
    return rows.map((row) => row.game_uid);
  }
}
