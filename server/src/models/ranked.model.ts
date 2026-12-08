/** A player's ranked search. */
export interface QueueStatus {
  waitingSec: number;
  /** Accepted rating difference right now; null = any opponent. */
  window: number | null;
}
