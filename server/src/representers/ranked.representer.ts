import type { QueueStatus } from '../models/ranked.model.js';

import { represent, type Representation } from './representation.js';

export type RankedStatusBody = Representation<{ waitingSec: number; window: number | null }>;
export type RankedMatchedBody = Representation<{ gameUid: string }>;

export const RankedRepresenter = {
  status(status: QueueStatus): RankedStatusBody {
    return represent({ waitingSec: status.waitingSec, window: status.window });
  },

  matched(gameUid: string): RankedMatchedBody {
    return represent({ gameUid });
  },

  left(searching: boolean): Representation<{ left: boolean }> {
    return represent({ left: searching });
  },
};
