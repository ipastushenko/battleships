import { createRemoteJWKSet, jwtVerify } from 'jose';

import { AppError } from '../errors/app-error.js';
import { ErrorCode } from '../errors/error-codes.js';

const GOOGLE_KEYS_URL = new URL('https://www.googleapis.com/oauth2/v3/certs');
const GOOGLE_ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];

/** The parts of a Google identity we use. The email is deliberately not read. */
export interface GoogleIdentity {
  sub: string;
  givenName: string | null;
}

export interface GoogleTokenVerifier {
  /** Verifies a Google ID token (the `credential` from Google sign-in). */
  verify: (credential: string) => Promise<GoogleIdentity>;
}

/** Verifies Google ID tokens against Google's published keys (cached by jose). */
export function createGoogleVerifier(clientId: string): GoogleTokenVerifier {
  const keys = createRemoteJWKSet(GOOGLE_KEYS_URL);
  return {
    async verify(credential) {
      try {
        const { payload } = await jwtVerify(credential, keys, {
          issuer: GOOGLE_ISSUERS,
          audience: clientId,
        });
        if (typeof payload.sub !== 'string' || payload.sub === '') throw new Error('No subject');
        return {
          sub: payload.sub,
          givenName: typeof payload.given_name === 'string' ? payload.given_name : null,
        };
      } catch {
        throw new AppError(ErrorCode.UNAUTHORIZED, 'Google sign-in failed');
      }
    },
  };
}
