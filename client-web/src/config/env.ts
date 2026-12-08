import { z } from 'zod';

const envSchema = z.object({
  VITE_SERVER_URL: z.url().default('http://localhost:3000'),
  VITE_GOOGLE_CLIENT_ID: z.string().trim().default(''),
  VITE_DEV_LOGIN: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
});

const parsed = envSchema.safeParse(import.meta.env);
if (!parsed.success) {
  throw new Error(`Invalid client configuration:\n${z.prettifyError(parsed.error)}`);
}

export const env = {
  serverUrl: parsed.data.VITE_SERVER_URL,
  /** Empty when Google sign-in is not configured. */
  googleClientId: parsed.data.VITE_GOOGLE_CLIENT_ID,
  devLogin: parsed.data.VITE_DEV_LOGIN,
} as const;
