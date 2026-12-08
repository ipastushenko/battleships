import { AppError } from '../errors/app-error.js';
import { ErrorCode } from '../errors/error-codes.js';
import type { Executor } from '../repositories/executor.js';
import type { GameRepository } from '../repositories/game.repository.js';
import type { LockRepository } from '../repositories/lock.repository.js';
import { uuid7Timestamp } from '../utils/uuid7.js';

import type { Clock } from './transaction.js';

export interface RateLimitDeps {
  games: GameRepository;
  locks: LockRepository;
  limit: number;
  windowSec: number;
  clock: Clock;
}

/**
 * At most `limit` game creations per client IP within `windowSec`.
 * Counted in the database (survives restarts, works across server instances).
 */
export class RateLimitService {
  constructor(private readonly deps: RateLimitDeps) {}

  /**
   * Call inside the transaction that creates the game: the advisory lock makes
   * parallel requests from one IP wait for each other, so none can slip past the limit.
   */
  async assertCanCreateGame(tx: Executor, ip: string): Promise<void> {
    const { games, locks, limit, windowSec, clock } = this.deps;
    await locks.lockForTransaction(tx, `game-create:${ip}`);
    const now = clock().getTime();
    const windowMs = windowSec * 1000;
    const { count, oldestUid } = await games.countCreatedByIpSince(
      tx,
      ip,
      new Date(now - windowMs),
    );
    if (count < limit) return;

    const oldest = oldestUid ? uuid7Timestamp(oldestUid) : now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    throw new AppError(
      ErrorCode.RATE_LIMITED,
      `Too many games created, try again in ${retryAfterSec} s`,
      { retryAfterSec },
    );
  }
}
