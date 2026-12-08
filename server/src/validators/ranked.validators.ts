import { z } from 'zod';

/** `ranked:join` / `ranked:leave` carry nothing. */
export const emptyPayloadSchema = z.union([z.undefined(), z.object({}).strict()]);
