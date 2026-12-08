import { z } from 'zod';

import { ROOM_CODE_LENGTH } from '../utils/crypto.js';

export const NICKNAME_MAX_LENGTH = 20;

/** Trimmed nickname, 1–20 printable characters, no control characters. */
export const nicknameSchema = z
  .string()
  .trim()
  .min(1, 'Name is required')
  .max(NICKNAME_MAX_LENGTH, `Name must be at most ${NICKNAME_MAX_LENGTH} characters`)
  // eslint-disable-next-line no-control-regex -- rejecting control characters is the point
  .regex(/^[^\u0000-\u001f\u007f]*$/u, 'Name contains invalid characters');

export const uidSchema = z.uuid();

/** Base64url secret of 32 bytes (43 characters). */
export const secretSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/u, 'Invalid token');

export const roomCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .length(ROOM_CODE_LENGTH, `Room code has ${ROOM_CODE_LENGTH} characters`);
