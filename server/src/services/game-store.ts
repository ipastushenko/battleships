import { AppError } from '../errors/app-error.js';
import { ErrorCode } from '../errors/error-codes.js';
import type { GameEvent } from '../game/game-engine.js';
import { getRuleset } from '../game/rules/index.js';
import type { Game, GameCore, Seat } from '../models/game.model.js';
import type { Player } from '../models/player.model.js';
import type { GameRatings } from '../models/rating.model.js';
import type { Executor } from '../repositories/executor.js';
import type { GamePlayerRepository, SeatPlayer } from '../repositories/game-player.repository.js';
import type { GameRepository, LoadedGame } from '../repositories/game.repository.js';
import type { MoveRepository } from '../repositories/move.repository.js';
import type { RoomCodeRepository } from '../repositories/room-code.repository.js';

import type { GameLock } from './game-lock.js';
import type { GameNotifier, GameSnapshot } from './game-notifier.js';
import type { Clock, RunInTransaction } from './transaction.js';

export interface GameStoreDeps {
  games: GameRepository;
  gamePlayers: GamePlayerRepository;
  moves: MoveRepository;
  roomCodes: RoomCodeRepository;
  runInTransaction: RunInTransaction;
  lock: GameLock;
  notifier: GameNotifier;
  clock: Clock;
  /** Optional rating hooks (the store itself knows nothing about Elo). */
  ratings?: GameRatingHooks;
  /** Optional move clock: the deadline a game gets after a change (null: no clock). */
  deadlines?: (previous: Game, next: Game, now: Date) => Date | null;
}

export interface GameRatingHooks {
  /** Runs in the transaction that finishes a game. */
  applyResult: (tx: Executor, game: Game, seats: readonly SeatPlayer[]) => Promise<void>;
  ratingsFor: (
    db: Executor,
    game: Game,
    seats: readonly SeatPlayer[],
  ) => Promise<GameRatings | null>;
}

export interface MutationContext {
  tx: Executor;
  loaded: LoadedGame;
  seats: SeatPlayer[];
}

export interface MutationResult<T> {
  /** New engine state; omit when nothing in the game itself changed. */
  core?: GameCore;
  events?: GameEvent[];
  value: T;
}

const OVER: ReadonlySet<Game['status']> = new Set(['finished', 'cancelled']);

/** The seat a player holds in a game, or null. */
export function seatOf(seats: readonly SeatPlayer[], player: Player): Seat | null {
  return seats.find((s) => s.player.uid === player.uid)?.seat ?? null;
}

/**
 * Loads, changes and saves games consistently:
 * per-game lock → transaction → row lock → change → save (+ history) → commit → notify players.
 */
export class GameStore {
  constructor(private readonly deps: GameStoreDeps) {}

  async mutate<T>(
    gameUid: string,
    change: (ctx: MutationContext) => Promise<MutationResult<T>>,
  ): Promise<{ snapshot: GameSnapshot; value: T }> {
    const { lock, runInTransaction, notifier } = this.deps;
    const outcome = await lock.run(gameUid, () =>
      runInTransaction(async (tx) => {
        const loaded = await this.deps.games.findByUid(tx, gameUid, { forUpdate: true });
        if (!loaded) throw new AppError(ErrorCode.GAME_NOT_FOUND, 'Game not found');
        const seats = await this.deps.gamePlayers.listSeatPlayers(tx, gameUid);
        const result = await change({ tx, loaded, seats });
        const events = result.events ?? [];
        const game = result.core
          ? await this.persist(tx, loaded, result.core, events, seats)
          : loaded.game;
        const snapshot = await this.buildSnapshot(tx, game);
        return { snapshot, events, value: result.value };
      }),
    );
    notifier.gameChanged(outcome.snapshot, outcome.events);
    return { snapshot: outcome.snapshot, value: outcome.value };
  }

  /** Current snapshot without changing anything. */
  async snapshot(db: Executor, gameUid: string): Promise<GameSnapshot> {
    const loaded = await this.deps.games.findByUid(db, gameUid);
    if (!loaded) throw new AppError(ErrorCode.GAME_NOT_FOUND, 'Game not found');
    return this.buildSnapshot(db, loaded.game);
  }

  /** Sends the current state to the game's players (e.g. after presence changes). */
  async publish(db: Executor, gameUid: string): Promise<GameSnapshot> {
    const snapshot = await this.snapshot(db, gameUid);
    this.deps.notifier.gameChanged(snapshot, []);
    return snapshot;
  }

  async buildSnapshot(db: Executor, game: Game): Promise<GameSnapshot> {
    const [seats, code] = await Promise.all([
      this.deps.gamePlayers.listSeatPlayers(db, game.uid),
      this.deps.roomCodes.findByGame(db, game.uid),
    ]);
    const ratings = (await this.deps.ratings?.ratingsFor(db, game, seats)) ?? null;
    const clock =
      game.deadlineAt && !OVER.has(game.status)
        ? { msLeft: Math.max(0, game.deadlineAt.getTime() - this.deps.clock().getTime()) }
        : null;
    return { game, ruleset: getRuleset(game.rulesVersion), code, seats, ratings, clock };
  }

  /** Saves the new state, appends shots to history and closes finished games. */
  private async persist(
    tx: Executor,
    loaded: LoadedGame,
    core: GameCore,
    events: readonly GameEvent[],
    seats: readonly SeatPlayer[],
  ): Promise<Game> {
    const wasOver = OVER.has(loaded.game.status);
    const isOver = OVER.has(core.status);
    const now = this.deps.clock();
    const changed: Game = {
      ...loaded.game,
      ...core,
      finishedAt: isOver && !wasOver ? now : loaded.game.finishedAt,
    };
    const game: Game = {
      ...changed,
      deadlineAt: this.deps.deadlines ? this.deps.deadlines(loaded.game, changed, now) : null,
    };
    await this.deps.games.save(tx, game, loaded.version);

    for (const event of events) {
      if (event.type === 'shot') {
        await this.deps.moves.append(tx, {
          gameUid: game.uid,
          seq: event.seq,
          seat: event.seat,
          x: event.x,
          y: event.y,
          result: event.result,
        });
      }
    }
    if (isOver && !wasOver) {
      await this.deps.gamePlayers.markFinished(tx, game.uid);
      await this.deps.roomCodes.release(tx, game.uid);
      await this.deps.ratings?.applyResult(tx, game, seats);
    }
    return game;
  }
}
