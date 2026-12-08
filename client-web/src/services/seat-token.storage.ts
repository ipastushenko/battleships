import { z } from 'zod';

import { readStored, writeStored } from './storage';

const key = (gameUid: string): string => `battleship.seat.${gameUid}`;

/** Remembers the "continue on another device" secret of a game this browser plays. */
export function saveSeatToken(gameUid: string, seatToken: string | null): void {
  if (seatToken) writeStored(key(gameUid), seatToken);
}

export function loadSeatToken(gameUid: string): string | null {
  return readStored(key(gameUid), z.string());
}
