import { describe, expect, it } from 'vitest';

import { loadEnv } from '../../../src/config/env.js';

const REQUIRED = { JWT_SECRET: 'x'.repeat(32) };

describe('loadEnv', () => {
  it('applies defaults', () => {
    const env = loadEnv(REQUIRED);
    expect(env.PORT).toBe(3000);
    expect(env.CORS_ORIGINS).toEqual(['http://localhost:5173']);
    expect(env.TRUST_PROXY).toBe(false);
    expect(env.ACCESS_TOKEN_TTL_SEC).toBe(900);
    expect(env.GOOGLE_CLIENT_ID).toBe('');
    expect(env.DEV_LOGIN_ENABLED).toBe(false);
  });

  it('parses a comma-separated origin list', () => {
    const env = loadEnv({ ...REQUIRED, CORS_ORIGINS: 'http://a.test, http://b.test' });
    expect(env.CORS_ORIGINS).toEqual(['http://a.test', 'http://b.test']);
  });

  it('fails fast on an invalid port', () => {
    expect(() => loadEnv({ ...REQUIRED, PORT: 'abc' })).toThrow(
      /Invalid environment configuration/,
    );
  });

  it('requires a long JWT secret', () => {
    expect(() => loadEnv({})).toThrow(/JWT_SECRET/);
    expect(() => loadEnv({ JWT_SECRET: 'short' })).toThrow(/at least 32/);
  });

  it('refuses dev login in production', () => {
    expect(() =>
      loadEnv({ ...REQUIRED, NODE_ENV: 'production', DEV_LOGIN_ENABLED: 'true' }),
    ).toThrow(/must not be used in production/);
    expect(loadEnv({ ...REQUIRED, DEV_LOGIN_ENABLED: 'true' }).DEV_LOGIN_ENABLED).toBe(true);
  });
});
