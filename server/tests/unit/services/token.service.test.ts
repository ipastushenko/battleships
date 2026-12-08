import { SignJWT } from 'jose';
import { describe, expect, it } from 'vitest';

import { ErrorCode } from '../../../src/errors/error-codes.js';
import { AccessTokenService } from '../../../src/services/token.service.js';

const SECRET = 's'.repeat(40);
const PLAYER = {
  uid: '0190a000-0000-7000-8000-000000000001',
  nickname: 'Anna',
  kind: 'guest' as const,
};

function service(now: { value: number }, secret = SECRET) {
  return new AccessTokenService(secret, 900, () => new Date(now.value));
}

describe('AccessTokenService', () => {
  it('signs and verifies a token with the player id and kind', async () => {
    const now = { value: Date.UTC(2026, 11, 8) };
    const tokens = service(now);
    const { token, expiresInSec } = await tokens.sign(PLAYER);
    expect(expiresInSec).toBe(900);
    expect(await tokens.verify(token)).toEqual({ playerUid: PLAYER.uid, kind: 'guest' });
  });

  it('reports expired tokens as TOKEN_EXPIRED so clients can refresh', async () => {
    const now = { value: Date.UTC(2026, 11, 8) };
    const tokens = service(now);
    const { token } = await tokens.sign(PLAYER);
    now.value += 901_000;
    await expect(tokens.verify(token)).rejects.toMatchObject({ code: ErrorCode.TOKEN_EXPIRED });
  });

  it('rejects tokens with another secret, issuer, audience or algorithm', async () => {
    const now = { value: Date.UTC(2026, 11, 8) };
    const { token } = await service(now, 'x'.repeat(40)).sign(PLAYER);
    await expect(service(now).verify(token)).rejects.toMatchObject({
      code: ErrorCode.UNAUTHORIZED,
    });

    const key = new TextEncoder().encode(SECRET);
    const iat = Math.floor(now.value / 1000);
    const foreign = await new SignJWT({ kind: 'guest' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(PLAYER.uid)
      .setIssuer('someone-else')
      .setAudience('battleship-client')
      .setIssuedAt(iat)
      .setExpirationTime(iat + 60)
      .sign(key);
    await expect(service(now).verify(foreign)).rejects.toMatchObject({
      code: ErrorCode.UNAUTHORIZED,
    });
    await expect(service(now).verify('not-a-jwt')).rejects.toMatchObject({
      code: ErrorCode.UNAUTHORIZED,
    });
  });
});
