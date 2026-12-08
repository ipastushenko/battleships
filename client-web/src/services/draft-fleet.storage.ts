import { z } from 'zod';

import type { DraftShip } from '@/game/placement';

import { readStored, writeStored } from './storage';

const key = (gameUid: string): string => `battleship.draft.${gameUid}`;

const draftSchema = z.array(
  z.object({
    id: z.string(),
    shape: z.string(),
    rotation: z.number().int().min(0).max(3),
    mirrored: z.boolean(),
    anchor: z.object({ x: z.number().int(), y: z.number().int() }),
  }),
);

/** Ships placed but not confirmed yet, so a reload during placement keeps them. */
export function loadDraft(gameUid: string): DraftShip[] {
  return readStored(key(gameUid), draftSchema) ?? [];
}

export function saveDraft(gameUid: string, ships: readonly DraftShip[]): void {
  writeStored(key(gameUid), ships.length > 0 ? ships : null);
}

export function clearDraft(gameUid: string): void {
  writeStored(key(gameUid), null);
}
