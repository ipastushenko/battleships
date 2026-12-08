import { describe, expect, it } from 'vitest';

import { AuthRepresenter } from '../../../src/representers/auth.representer.js';
import { PlayerRepresenter } from '../../../src/representers/player.representer.js';

/** A model with extra fields, as if a repository leaked more than it should. */
const leakyPlayer = {
  uid: '0190a7e2-0000-7000-8000-000000000001',
  nickname: 'Anna',
  kind: 'account' as const,
  googleSub: '1234567890',
  lastSeenAt: new Date(),
};

describe('PlayerRepresenter', () => {
  it('self exposes exactly uid, nickname, kind and rating', () => {
    expect(PlayerRepresenter.self(leakyPlayer, 1042)).toEqual({
      uid: leakyPlayer.uid,
      nickname: 'Anna',
      kind: 'account',
      rating: 1042,
    });
  });

  it('public exposes only the nickname', () => {
    expect(PlayerRepresenter.public(leakyPlayer)).toEqual({ nickname: 'Anna' });
  });
});

describe('AuthRepresenter', () => {
  const issued = { player: leakyPlayer, accessToken: 'jwt', accessTokenExpiresInSec: 900 };

  it('never includes Google ids or timestamps, and no refresh token for browsers', () => {
    const body = AuthRepresenter.session(issued, null);
    expect(JSON.stringify(body)).not.toMatch(/googleSub|1234567890|lastSeenAt|refreshToken/u);
    expect(body).toEqual({
      accessToken: 'jwt',
      accessTokenExpiresInSec: 900,
      player: { uid: leakyPlayer.uid, nickname: 'Anna', kind: 'account', rating: null },
    });
  });

  it('adds the refresh token to the body only when asked (native clients)', () => {
    expect(AuthRepresenter.session(issued, 1000, 'refresh-secret').refreshToken).toBe(
      'refresh-secret',
    );
  });
});
