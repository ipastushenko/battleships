import type { Request, RequestHandler, Response } from 'express';

import { AppError } from '../errors/app-error.js';
import { ErrorCode } from '../errors/error-codes.js';
import { nativeRefreshSchema } from '../validators/auth.validators.js';

export const REFRESH_COOKIE = 'bs_refresh';
/** The cookie is only sent to the auth endpoints. */
const REFRESH_COOKIE_PATH = '/api/auth';
const CLIENT_HEADER = 'x-requested-with';
const CLIENT_HEADER_VALUE = 'battleship';
const NATIVE_CLIENT_HEADER = 'x-client';

/**
 * Cookie-based endpoints require a custom header. Browsers can't add it to cross-site form
 * posts without a CORS preflight, which our origin list refuses: this blocks CSRF.
 */
export function requireClientHeader(): RequestHandler {
  return (req, _res, next) => {
    if (req.get(CLIENT_HEADER) !== CLIENT_HEADER_VALUE) {
      throw new AppError(ErrorCode.UNAUTHORIZED, 'Missing client header');
    }
    next();
  };
}

/** Native apps (no cookie jar) send and receive the refresh token in the body. */
export function isNativeClient(req: Request): boolean {
  return req.get(NATIVE_CLIENT_HEADER) === 'native';
}

/** The refresh token from the cookie, or from the body for native clients. */
export function readRefreshToken(req: Request): string | undefined {
  if (isNativeClient(req)) {
    const parsed = nativeRefreshSchema.safeParse(req.body);
    return parsed.success ? parsed.data.refreshToken : undefined;
  }
  const cookies = req.cookies as Record<string, unknown> | undefined;
  const value = cookies?.[REFRESH_COOKIE];
  return typeof value === 'string' && value !== '' ? value : undefined;
}

export function setRefreshCookie(
  res: Response,
  refresh: { token: string; expiresAt: Date },
  secure: boolean,
): void {
  res.cookie(REFRESH_COOKIE, refresh.token, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: REFRESH_COOKIE_PATH,
    expires: refresh.expiresAt,
  });
}

export function clearRefreshCookie(res: Response, secure: boolean): void {
  res.clearCookie(REFRESH_COOKIE, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: REFRESH_COOKIE_PATH,
  });
}
