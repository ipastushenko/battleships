/** How a ranked search is going (pushed by the server every few seconds). */
export interface RankedStatus {
  waitingSec: number;
  /** Accepted rating difference right now; null = any opponent. */
  window: number | null;
}

export type RankedState = { phase: 'idle' } | { phase: 'searching'; status: RankedStatus };
