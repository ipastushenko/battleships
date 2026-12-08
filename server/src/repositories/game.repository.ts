import { sql, type Selectable } from 'kysely';

import type { GamesTable } from '../db/schema.js';
import { AppError } from '../errors/app-error.js';
import { ErrorCode } from '../errors/error-codes.js';
import { CURRENT_STATE_SCHEMA_VERSION, readStateDoc } from '../game/rules/state-upgraders.js';
import type {
  AiLevel,
  Game,
  GameCore,
  GameStateDoc,
  GameStatus,
  Seat,
} from '../models/game.model.js';

import type { Executor } from './executor.js';

/** A game plus its optimistic-locking version (kept out of the model on purpose). */
export interface LoadedGame {
  game: Game;
  version: number;
}

export interface CreateGameInput {
  rulesVersion: number;
  isPublic: boolean;
  aiLevel: AiLevel | null;
  rated?: boolean;
  deadlineAt?: Date | null;
  creatorIp: string;
  core: GameCore;
}

function toStateDoc(core: GameCore): GameStateDoc {
  return {
    schemaVersion: CURRENT_STATE_SCHEMA_VERSION,
    turn: core.turn,
    seats: core.seats,
    moveCount: core.moveCount,
  };
}

function toSeat(value: number | null): Seat | null {
  return value === 1 || value === 2 ? value : null;
}

function toLoadedGame(record: Selectable<GamesTable>): LoadedGame {
  const state = readStateDoc(record.state);
  return {
    version: record.version,
    game: {
      uid: record.uid,
      rulesVersion: record.rules_version,
      isPublic: record.is_public,
      aiLevel: record.ai_level,
      rated: record.rated,
      deadlineAt: record.deadline_at,
      status: record.status,
      finishReason: record.finish_reason,
      winnerSeat: toSeat(record.winner_seat),
      updatedAt: record.updated_at,
      finishedAt: record.finished_at,
      turn: state.turn,
      seats: state.seats,
      moveCount: state.moveCount,
    },
  };
}

/** Data access for games. Queries filter by uid so PostgreSQL prunes to one monthly partition. */
export class GameRepository {
  async create(db: Executor, input: CreateGameInput): Promise<LoadedGame> {
    const record = await db
      .insertInto('games')
      .values({
        rules_version: input.rulesVersion,
        is_public: input.isPublic,
        ai_level: input.aiLevel,
        rated: input.rated ?? false,
        deadline_at: input.deadlineAt ?? null,
        creator_ip: input.creatorIp,
        status: input.core.status,
        state: JSON.stringify(toStateDoc(input.core)),
      })
      .returningAll()
      .executeTakeFirstOrThrow();
    return toLoadedGame(record);
  }

  async findByUid(
    db: Executor,
    uid: string,
    options: { forUpdate?: boolean } = {},
  ): Promise<LoadedGame | null> {
    let query = db.selectFrom('games').selectAll().where('uid', '=', uid);
    if (options.forUpdate) query = query.forUpdate();
    const record = await query.executeTakeFirst();
    return record ? toLoadedGame(record) : null;
  }

  /** Saves a changed game. Throws CONFLICT if someone else saved it since it was loaded. */
  async save(db: Executor, game: Game, expectedVersion: number): Promise<number> {
    const result = await db
      .updateTable('games')
      .set({
        status: game.status,
        finish_reason: game.finishReason,
        winner_seat: game.winnerSeat,
        finished_at: game.finishedAt,
        deadline_at: game.deadlineAt,
        state: JSON.stringify(toStateDoc(game)),
        version: expectedVersion + 1,
        updated_at: new Date(),
      })
      .where('uid', '=', game.uid)
      .where('version', '=', expectedVersion)
      .executeTakeFirst();
    if (result.numUpdatedRows === 0n) {
      throw new AppError(ErrorCode.CONFLICT, 'The game was changed concurrently, try again');
    }
    return expectedVersion + 1;
  }

  /**
   * Games created from `ip` since `since`, and the creation uid of the oldest one.
   * The uid bound lets PostgreSQL scan only the current partition(s).
   */
  async countCreatedByIpSince(
    db: Executor,
    ip: string,
    since: Date,
  ): Promise<{ count: number; oldestUid: string | null }> {
    const row = await db
      .selectFrom('games')
      // uuid has no min(); its text form sorts the same way
      .select((eb) => [
        eb.fn.countAll<string>().as('count'),
        sql<string | null>`min(uid::text)`.as('oldest'),
      ])
      .where('creator_ip', '=', ip)
      .where('uid', '>=', sql<string>`uuid7_bound(${since})`)
      .executeTakeFirstOrThrow();
    return { count: Number(row.count), oldestUid: row.oldest };
  }

  /** Oldest public waiting game of a rules version, not created by `excludePlayerUid`. Row-locked. */
  async claimWaitingPublic(
    db: Executor,
    input: { rulesVersion: number; since: Date; excludePlayerUid: string },
  ): Promise<LoadedGame | null> {
    const record = await db
      .selectFrom('games')
      .selectAll()
      .where('status', '=', 'waiting')
      .where('is_public', '=', true)
      .where('rules_version', '=', input.rulesVersion)
      .where('uid', '>=', sql<string>`uuid7_bound(${input.since})`)
      .where((eb) =>
        eb.not(
          eb.exists(
            eb
              .selectFrom('game_players')
              .select('game_players.seat')
              .whereRef('game_players.game_uid', '=', 'games.uid')
              .where('game_players.player_uid', '=', input.excludePlayerUid),
          ),
        ),
      )
      .orderBy('uid')
      .limit(1)
      .forUpdate()
      .skipLocked()
      .executeTakeFirst();
    return record ? toLoadedGame(record) : null;
  }

  /** Rated games whose clock ran out (small partial index). */
  async findExpiredDeadlines(db: Executor, now: Date, limit: number): Promise<string[]> {
    const rows = await db
      .selectFrom('games')
      .select('uid')
      .where('rated', '=', true)
      .where('status', 'in', ['placement', 'playing'])
      .where('deadline_at', '<=', now)
      .orderBy('deadline_at')
      .limit(limit)
      .execute();
    return rows.map((row) => row.uid);
  }

  /** Games in one of `statuses` not updated since `before` (housekeeping). */
  async findStaleUids(
    db: Executor,
    input: { statuses: readonly GameStatus[]; before: Date; limit: number },
  ): Promise<string[]> {
    const rows = await db
      .selectFrom('games')
      .select('uid')
      .where('status', 'in', input.statuses)
      .where('updated_at', '<', input.before)
      .orderBy('updated_at')
      .limit(input.limit)
      .execute();
    return rows.map((row) => row.uid);
  }
}
