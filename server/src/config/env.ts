import { z } from 'zod';

const booleanFromString = z
  .enum(['true', 'false'])
  .default('false')
  .transform((value) => value === 'true');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:5173')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter((origin) => origin.length > 0),
    ),
  TRUST_PROXY: booleanFromString,

  DATABASE_URL: z.url().default('postgres://battleship:battleship@localhost:5432/battleship'),
  DB_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
  DB_POOL_IDLE_TIMEOUT_MS: z.coerce.number().int().min(0).default(30_000),
  DB_POOL_CONNECTION_TIMEOUT_MS: z.coerce.number().int().min(100).default(5_000),
  DB_CONNECT_RETRY_MAX_MS: z.coerce.number().int().min(100).default(10_000),

  GAME_CREATE_LIMIT: z.coerce.number().int().min(1).default(10),
  GAME_CREATE_WINDOW_SEC: z.coerce.number().int().min(1).default(300),

  // --- auth
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must have at least 32 characters'),
  ACCESS_TOKEN_TTL_SEC: z.coerce.number().int().min(30).default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).default(30),
  COOKIE_SECURE: booleanFromString,
  /** Google OAuth "Web application" client id; empty disables Google sign-in. */
  GOOGLE_CLIENT_ID: z.string().trim().default(''),
  /** Sign-in without Google for local testing only; refused in production. */
  DEV_LOGIN_ENABLED: booleanFromString,
  AUTH_CREATE_LIMIT: z.coerce.number().int().min(1).default(20),
  AUTH_CREATE_WINDOW_SEC: z.coerce.number().int().min(1).default(300),

  // --- ranked games
  RANKED_TURN_SEC: z.coerce.number().int().min(5).default(60),
  RANKED_PLACEMENT_SEC: z.coerce.number().int().min(10).default(120),
});

export type Env = z.infer<typeof envSchema>;

/**
 * Reads and validates environment variables.
 * Throws with a readable message on invalid configuration, so the server fails fast.
 */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema
    .refine((env) => !(env.DEV_LOGIN_ENABLED && env.NODE_ENV === 'production'), {
      error: 'DEV_LOGIN_ENABLED must not be used in production',
      path: ['DEV_LOGIN_ENABLED'],
    })
    .safeParse(source);
  if (!result.success) {
    throw new Error(`Invalid environment configuration:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
