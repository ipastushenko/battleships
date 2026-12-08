import { timeout } from '../game/game-engine.js';
import type { Logger } from '../logger.js';
import type { Game, Seat } from '../models/game.model.js';
import type { Executor } from '../repositories/executor.js';
import type { GameRepository } from '../repositories/game.repository.js';

import type { GameStore } from './game-store.js';
import type { Clock } from './transaction.js';

const SWEEP_INTERVAL_MS = 2_000;
const SWEEP_BATCH = 50;

export interface ClockSettings {
  placementSec: number;
  turnSec: number;
}

/**
 * The move clock of rated games: a shared time for placing fleets, then a time per shot
 * (every shot resets it). Whoever lets it run out loses; in rated games this replaces
 * waiting for an offline opponent.
 */
export function deadlinePolicy(settings: ClockSettings) {
  return (previous: Game, next: Game, now: Date): Date | null => {
    if (!next.rated) return null;
    if (next.status === 'placement') {
      return previous.deadlineAt ?? new Date(now.getTime() + settings.placementSec * 1000);
    }
    if (next.status === 'playing') {
      const moved = previous.status !== 'playing' || previous.moveCount !== next.moveCount;
      return moved ? new Date(now.getTime() + settings.turnSec * 1000) : previous.deadlineAt;
    }
    return null;
  };
}

/** Who loses when the clock runs out: unready seats in placement, the mover in battle. */
export function timeoutLoser(game: Game): Seat | null {
  if (game.status === 'playing') return game.turn;
  const unready = ([1, 2] as const).filter((seat) => !game.seats[seat].ready);
  return unready.length === 1 ? (unready[0] ?? null) : null;
}

export interface GameClockDeps {
  games: GameRepository;
  store: GameStore;
  db: Executor;
  logger: Logger;
  clock: Clock;
}

/** Ends rated games whose clock ran out. */
export class GameClockService {
  private timer: NodeJS.Timeout | undefined;
  private running = false;

  constructor(private readonly deps: GameClockDeps) {}

  async sweep(): Promise<number> {
    const now = this.deps.clock();
    const uids = await this.deps.games.findExpiredDeadlines(this.deps.db, now, SWEEP_BATCH);
    let ended = 0;
    for (const uid of uids) {
      try {
        const { value } = await this.deps.store.mutate(uid, ({ loaded }) => {
          const { game } = loaded;
          // re-checked under the lock: a move may have just reset the clock
          const expired =
            game.rated &&
            (game.status === 'placement' || game.status === 'playing') &&
            game.deadlineAt !== null &&
            game.deadlineAt.getTime() <= this.deps.clock().getTime();
          if (!expired) return Promise.resolve({ value: false });
          const { core, events } = timeout(game, timeoutLoser(game));
          return Promise.resolve({ core, events, value: true });
        });
        if (value) ended++;
      } catch (error: unknown) {
        this.deps.logger.error({ err: error, gameUid: uid }, 'Clock timeout failed');
      }
    }
    return ended;
  }

  start(): void {
    this.timer = setInterval(() => {
      if (this.running) return;
      this.running = true;
      this.sweep()
        .catch((error: unknown) => {
          this.deps.logger.error({ err: error }, 'Clock sweep failed');
        })
        .finally(() => {
          this.running = false;
        });
    }, SWEEP_INTERVAL_MS);
    this.timer.unref();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
  }
}
