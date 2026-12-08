import { sql } from 'kysely';

import type { Logger } from '../logger.js';
import { backoffDelayMs, sleep } from '../utils/backoff.js';

import type { Db } from './pool.js';

export interface DatabaseConnectorOptions {
  db: Db;
  logger: Logger;
  retryMaxMs: number;
  /** Runs once after the first successful connection (migrations, partitions). */
  onFirstConnect: () => Promise<void>;
}

/**
 * Waits for the database without blocking server startup.
 * Retries `SELECT 1` with backoff forever, then runs the setup once and marks itself ready.
 * While not ready, services answer SERVER_NOT_READY instead of failing randomly.
 */
export class DatabaseConnector {
  private ready = false;
  private readonly abort = new AbortController();

  constructor(private readonly options: DatabaseConnectorOptions) {}

  isReady(): boolean {
    return this.ready;
  }

  /** Starts connecting in the background. Never rejects; failures are logged and retried. */
  start(): void {
    void this.connectLoop();
  }

  stop(): void {
    this.abort.abort();
  }

  /** Live check used by the health endpoint. */
  async ping(): Promise<boolean> {
    try {
      await sql`SELECT 1`.execute(this.options.db);
      return true;
    } catch {
      return false;
    }
  }

  private async connectLoop(): Promise<void> {
    const { logger, retryMaxMs } = this.options;
    for (let attempt = 1; !this.abort.signal.aborted; attempt++) {
      try {
        await sql`SELECT 1`.execute(this.options.db);
        await this.options.onFirstConnect();
        this.ready = true;
        logger.info({ attempt }, 'Database ready');
        return;
      } catch (error: unknown) {
        const delayMs = backoffDelayMs(attempt, retryMaxMs);
        logger.warn(
          { err: error, attempt, retryInMs: delayMs },
          'Database not available, retrying',
        );
        try {
          await sleep(delayMs, this.abort.signal);
        } catch {
          return; // stopped
        }
      }
    }
  }
}
