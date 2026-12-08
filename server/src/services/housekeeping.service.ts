import { abandon } from '../game/game-engine.js';
import type { Logger } from '../logger.js';
import type { GameStatus } from '../models/game.model.js';
import type { Executor } from '../repositories/executor.js';
import type { GameRepository } from '../repositories/game.repository.js';

import type { GameStore } from './game-store.js';
import type { Clock } from './transaction.js';

const HOUR_MS = 60 * 60 * 1000;
const BATCH_SIZE = 200;

interface StaleRule {
  statuses: readonly GameStatus[];
  ttlMs: number;
}

const STALE_RULES: readonly StaleRule[] = [
  // rooms nobody joined → cancelled
  { statuses: ['waiting'], ttlMs: 24 * HOUR_MS },
  // started games without any action → finished/abandoned
  { statuses: ['placement', 'playing'], ttlMs: 7 * 24 * HOUR_MS },
];

export interface HousekeepingDeps {
  games: GameRepository;
  store: GameStore;
  db: Executor;
  logger: Logger;
  clock: Clock;
  /** Deletes expired sign-in sessions; returns how many. */
  purgeSessions?: () => Promise<number>;
}

/** Closes forgotten games. Only updates rows; history is never deleted. */
export class HousekeepingService {
  private timer: NodeJS.Timeout | undefined;

  constructor(private readonly deps: HousekeepingDeps) {}

  /** Closes one batch per rule; returns how many games were closed. */
  async runOnce(): Promise<number> {
    let closed = 0;
    for (const rule of STALE_RULES) closed += await this.closeStale(rule);
    if (closed > 0) this.deps.logger.info({ closed }, 'Closed stale games');
    const purged = (await this.deps.purgeSessions?.()) ?? 0;
    if (purged > 0) this.deps.logger.info({ purged }, 'Deleted expired sessions');
    return closed;
  }

  startHourly(): void {
    this.timer = setInterval(() => {
      this.runOnce().catch((error: unknown) => {
        this.deps.logger.error({ err: error }, 'Housekeeping failed');
      });
    }, HOUR_MS);
    this.timer.unref();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private async closeStale(rule: StaleRule): Promise<number> {
    const before = new Date(this.deps.clock().getTime() - rule.ttlMs);
    const uids = await this.deps.games.findStaleUids(this.deps.db, {
      statuses: rule.statuses,
      before,
      limit: BATCH_SIZE,
    });
    let closed = 0;
    for (const uid of uids) {
      const { value } = await this.deps.store.mutate(uid, ({ loaded }) => {
        const { game } = loaded;
        // re-check under the lock: someone may have played meanwhile
        if (!rule.statuses.includes(game.status) || game.updatedAt >= before) {
          return Promise.resolve({ value: false });
        }
        const { core, events } = abandon(game);
        return Promise.resolve({ core, events, value: true });
      });
      if (value) closed++;
    }
    return closed;
  }
}
