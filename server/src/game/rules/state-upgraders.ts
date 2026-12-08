import { z } from 'zod';

import type { GameStateDoc } from '../../models/game.model.js';

/*
 * The stored game state (games.state jsonb) has its own format version (schemaVersion),
 * independent of the rules version. Old documents are upgraded on read, one step at a time,
 * so a format change never needs a mass migration of a huge table.
 */

const coordSchema = z.object({ x: z.number().int(), y: z.number().int() });
const shipSchema = z.object({
  id: z.string(),
  shape: z.enum(['I1', 'I2', 'I3', 'L3', 'I4', 'O4', 'L4']),
  cells: z.array(coordSchema),
});
const shotSchema = coordSchema.extend({
  seq: z.number().int().positive(),
  result: z.enum(['miss', 'hit', 'sunk']),
});
const seatSchema = z.object({
  ready: z.boolean(),
  ships: z.array(shipSchema),
  shotsReceived: z.array(shotSchema),
});
const seatNumber = z.union([z.literal(1), z.literal(2)]);

const stateV1Schema = z.object({
  schemaVersion: z.literal(1),
  turn: seatNumber.nullable(),
  seats: z.object({ 1: seatSchema, 2: seatSchema }),
  moveCount: z.number().int().min(0),
});

export const CURRENT_STATE_SCHEMA_VERSION = 1;

/** Parses a stored state document of any known format and returns the current format. */
export function readStateDoc(raw: unknown): GameStateDoc {
  // Future: switch on (raw as {schemaVersion}).schemaVersion and upgrade v1 → v2 → …
  return stateV1Schema.parse(raw);
}
