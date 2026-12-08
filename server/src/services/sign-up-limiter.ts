import { AppError } from '../errors/app-error.js';
import { ErrorCode } from '../errors/error-codes.js';

import type { Clock } from './transaction.js';

/**
 * Sliding-window limit per key (client IP), kept in memory. Used for guest/dev sign-ups,
 * where storing IPs in the database just for this isn't worth it. Per server instance.
 */
export class SignUpLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly limit: number,
    private readonly windowSec: number,
    private readonly clock: Clock,
  ) {}

  /** Records a hit; throws RATE_LIMITED (with retryAfterSec) when over the limit. */
  hit(key: string): void {
    const now = this.clock().getTime();
    const windowMs = this.windowSec * 1000;
    const recent = (this.hits.get(key) ?? []).filter((at) => at > now - windowMs);
    if (recent.length >= this.limit) {
      const oldest = recent[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
      this.hits.set(key, recent);
      throw new AppError(
        ErrorCode.RATE_LIMITED,
        `Too many sign-ups, try again in ${retryAfterSec} s`,
        { retryAfterSec },
      );
    }
    recent.push(now);
    this.hits.set(key, recent);
    this.prune(now - windowMs);
  }

  /** Drops keys with no recent hits so the map doesn't grow forever. */
  private prune(before: number): void {
    if (this.hits.size < 1000) return;
    for (const [key, times] of this.hits) {
      if (times.every((at) => at <= before)) this.hits.delete(key);
    }
  }
}
