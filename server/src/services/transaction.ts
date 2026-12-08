import type { Executor } from '../repositories/executor.js';

/** Runs `work` in one database transaction (commit on success, rollback on error). */
export type RunInTransaction = <T>(work: (tx: Executor) => Promise<T>) => Promise<T>;

/** Current time; injected so tests can control it. */
export type Clock = () => Date;
