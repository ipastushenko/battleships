import { z } from 'zod';

import { nicknameSchema, secretSchema } from './common.validators.js';

/** Google ID tokens are JWTs: three base64url parts. Generous length cap. */
const MAX_CREDENTIAL_LENGTH = 4096;

export const guestSignInSchema = z.object({ nickname: nicknameSchema }).strict();
export const devSignInSchema = z.object({ nickname: nicknameSchema }).strict();
export const googleSignInSchema = z
  .object({
    credential: z
      .string()
      .max(MAX_CREDENTIAL_LENGTH)
      .regex(/^[\w-]+\.[\w-]+\.[\w-]+$/u, 'Invalid Google credential'),
  })
  .strict();
/** Native clients send the refresh token in the body instead of a cookie. */
export const nativeRefreshSchema = z.object({ refreshToken: secretSchema }).strict();
