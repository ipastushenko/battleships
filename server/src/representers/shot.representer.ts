import type { GameEvent } from '../game/game-engine.js';
import type { Coord } from '../models/coord.model.js';
import type { Seat } from '../models/game.model.js';
import type { ShotResult } from '../models/shot.model.js';
import { coordLabel } from '../utils/coord-label.js';

import { represent, type Representation } from './representation.js';

type ShotEvent = Extract<GameEvent, { type: 'shot' }>;
export type Side = 'you' | 'opponent';

export function sideOf(seat: Seat, viewer: Seat): Side {
  return seat === viewer ? 'you' : 'opponent';
}

export type ShotEventBody = Representation<{
  gameUid: string;
  seq: number;
  by: Side;
  x: number;
  y: number;
  coord: string;
  result: ShotResult;
  sunkShip: { shape: string; cells: Coord[] } | null;
  autoMarked: Coord[];
  nextTurn: Side | null;
}>;

/** A single shot as it happens, for animation. Built per viewer (you/opponent). */
export const ShotRepresenter = {
  event(gameUid: string, event: ShotEvent, viewer: Seat): ShotEventBody {
    return represent({
      gameUid,
      seq: event.seq,
      by: sideOf(event.seat, viewer),
      x: event.x,
      y: event.y,
      coord: coordLabel(event.x, event.y),
      result: event.result,
      sunkShip: event.sunkShip
        ? {
            shape: event.sunkShip.shape,
            cells: event.sunkShip.cells.map(({ x, y }) => ({ x, y })),
          }
        : null,
      autoMarked: event.autoMarked.map(({ x, y }) => ({ x, y })),
      nextTurn: event.nextTurn === null ? null : sideOf(event.nextTurn, viewer),
    });
  },
};
