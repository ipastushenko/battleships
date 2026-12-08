import { z } from 'zod';

import { ALL_SHAPE_IDS } from '../game/shape-catalogue.js';

import { roomCodeSchema, secretSchema, uidSchema } from './common.validators.js';

/*
 * Shape of incoming game payloads only. Game rules (board bounds, fleet composition,
 * whose turn it is) are checked by the engine with the game's own ruleset.
 */

/** Generous upper bounds that just keep payloads small; real limits come from the ruleset. */
const MAX_COORD = 63;
const MAX_SHIPS = 50;
const MAX_SHIP_CELLS = 16;

const coordSchema = z.object({
  x: z.int().min(0).max(MAX_COORD),
  y: z.int().min(0).max(MAX_COORD),
});

export const aiLevelSchema = z.enum(['easy', 'normal', 'hard']);

export const createGameSchema = z
  .object({
    vsComputer: z.boolean(),
    aiLevel: aiLevelSchema.optional(),
    isPublic: z.boolean().optional(),
    rulesVersion: z.int().positive().optional(),
  })
  .strict()
  .refine((input) => !input.vsComputer || input.aiLevel !== undefined, {
    error: 'Choose a computer level',
    path: ['aiLevel'],
  });

export const joinGameSchema = z
  .object({ gameUid: uidSchema.optional(), code: roomCodeSchema.optional() })
  .strict()
  .refine((input) => (input.gameUid === undefined) !== (input.code === undefined), {
    error: 'Give either a game link or a room code',
  });

export const openGameSchema = z
  .object({ gameUid: uidSchema, seatToken: secretSchema.optional() })
  .strict();

export const gameRefSchema = z.object({ gameUid: uidSchema }).strict();

export const placeFleetSchema = z
  .object({
    gameUid: uidSchema,
    ships: z
      .array(
        z
          .object({
            shape: z.enum(ALL_SHAPE_IDS),
            cells: z.array(coordSchema).min(1).max(MAX_SHIP_CELLS),
          })
          .strict(),
      )
      .min(1)
      .max(MAX_SHIPS),
  })
  .strict();

export const shootSchema = z
  .object({ gameUid: uidSchema, x: coordSchema.shape.x, y: coordSchema.shape.y })
  .strict();
