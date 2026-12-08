import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { DbHandles } from '../../../src/db/pool.js';
import { ErrorCode } from '../../../src/errors/error-codes.js';
import { PlayerRepository } from '../../../src/repositories/player.repository.js';
import { RatingRepository } from '../../../src/repositories/rating.repository.js';
import { SessionRepository } from '../../../src/repositories/session.repository.js';
import { AuthService } from '../../../src/services/auth.service.js';
import type { GoogleTokenVerifier } from '../../../src/services/google-identity.js';
import { createReadinessGuard } from '../../../src/services/readiness.js';
import { SignUpLimiter } from '../../../src/services/sign-up-limiter.js';
import { AccessTokenService } from '../../../src/services/token.service.js';
import { createTestDb, hasTestDatabase } from '../../helpers/test-db.js';

/** Fake Google: the credential "a.<sub>.<name>" stands for a verified ID token. */
const fakeGoogle: GoogleTokenVerifier = {
  verify(credential) {
    const [, sub, name] = credential.split('.');
    if (!sub) return Promise.reject(new Error('bad'));
    return Promise.resolve({ sub, givenName: name ?? null });
  },
};

describe.skipIf(!hasTestDatabase)('AuthService (integration)', () => {
  let handles: DbHandles;

  beforeAll(async () => {
    handles = await createTestDb();
  });

  afterAll(async () => {
    await handles.pool.end();
  });

  function setup(options: { devLogin?: boolean; signUpLimit?: number } = {}) {
    const now = { value: Date.now() };
    const clock = (): Date => new Date(now.value);
    const players = new PlayerRepository(handles.db);
    const ratings = new RatingRepository(handles.db);
    const auth = new AuthService({
      players,
      sessions: new SessionRepository(handles.db),
      ratings,
      tokens: new AccessTokenService('t'.repeat(40), 900, clock),
      google: fakeGoogle,
      devLoginEnabled: options.devLogin ?? false,
      refreshTtlDays: 30,
      signUpLimiter: new SignUpLimiter(options.signUpLimit ?? 100, 300, clock),
      runInTransaction: (work) => handles.db.transaction().execute((tx) => work(tx)),
      readiness: createReadinessGuard(() => true),
      clock,
    });
    return { auth, ratings, now };
  }

  it('creates a guest whose access token authenticates', async () => {
    const { auth } = setup();
    const session = await auth.guest('Anna', '10.0.0.1');
    expect(session.player).toMatchObject({ nickname: 'Anna', kind: 'guest' });
    expect(session.refresh?.token).toMatch(/^[\w-]{43}$/u);
    expect(await auth.authenticate(session.accessToken)).toEqual(session.player);
  });

  it('upgrades the current guest on first Google sign-in, keeping the same player', async () => {
    const { auth, ratings } = setup();
    const guest = await auth.guest('Boris', '10.0.0.2');
    const account = await auth.google('a.google-boris.Boris', guest.accessToken);
    expect(account.player).toEqual({ uid: guest.player.uid, nickname: 'Boris', kind: 'account' });
    expect((await ratings.find(account.player.uid))?.rating).toBe(1000);

    // the next Google sign-in (any device, no guest) finds the same account
    const again = await auth.google('a.google-boris.Whatever');
    expect(again.player.uid).toBe(guest.player.uid);
  });

  it('creates a new account from Google when there is no guest, with a safe nickname', async () => {
    const { auth } = setup();
    const account = await auth.google('a.google-new.');
    expect(account.player).toMatchObject({ kind: 'account', nickname: 'Player' });
  });

  it('a guest signing in to an existing account gets the account; the guest stays separate', async () => {
    const { auth } = setup();
    const existing = await auth.google('a.google-carl.Carl');
    const guest = await auth.guest('Tmp', '10.0.0.3');
    const signedIn = await auth.google('a.google-carl.Carl', guest.accessToken);
    expect(signedIn.player.uid).toBe(existing.player.uid);
    expect(await auth.authenticate(guest.accessToken)).toMatchObject({ kind: 'guest' });
  });

  it('rotates refresh tokens and treats reuse of an old one as theft', async () => {
    const { auth, now } = setup();
    const first = await auth.guest('Dana', '10.0.0.4');
    const oldToken = first.refresh?.token ?? '';
    const second = await auth.refresh(oldToken);
    expect(second.refresh?.token).toBeDefined();
    expect(second.refresh?.token).not.toBe(oldToken);

    // a second tab refreshing with the same cookie at the same moment is fine
    const parallel = await auth.refresh(oldToken);
    expect(parallel.refresh).toBeNull();
    expect(parallel.player.uid).toBe(first.player.uid);

    // the same old token much later: theft → the whole family is revoked
    now.value += 60_000;
    await expect(auth.refresh(oldToken)).rejects.toMatchObject({
      code: ErrorCode.SESSION_EXPIRED,
    });
    await expect(auth.refresh(second.refresh?.token ?? '')).rejects.toMatchObject({
      code: ErrorCode.SESSION_EXPIRED,
    });
  });

  it('logout ends the session, also within the rotation grace period', async () => {
    const { auth } = setup();
    const session = await auth.guest('Eve', '10.0.0.5');
    const oldToken = session.refresh?.token ?? '';
    const rotated = await auth.refresh(oldToken);
    expect(await auth.logout(rotated.refresh?.token ?? '')).toBe(session.player.uid);
    await expect(auth.refresh(oldToken)).rejects.toMatchObject({
      code: ErrorCode.SESSION_EXPIRED,
    });
  });

  it('expires sessions after their lifetime and purges them', async () => {
    const { auth, now } = setup();
    const session = await auth.guest('Finn', '10.0.0.6');
    now.value += 31 * 24 * 60 * 60 * 1000;
    await expect(auth.refresh(session.refresh?.token ?? '')).rejects.toMatchObject({
      code: ErrorCode.SESSION_EXPIRED,
    });
    expect(await auth.purgeExpiredSessions()).toBeGreaterThan(0);
  });

  it('allows dev sign-in only when enabled, and limits sign-ups per IP', async () => {
    await expect(setup().auth.dev('Tester', '10.0.0.7')).rejects.toMatchObject({
      code: ErrorCode.FEATURE_DISABLED,
    });
    const { auth } = setup({ devLogin: true, signUpLimit: 2 });
    const first = await auth.dev('Tester', '10.0.0.8');
    // signing in to an existing account again is not a sign-up and isn't limited
    for (let i = 0; i < 3; i++) {
      expect((await auth.dev('tester', '10.0.0.8')).player.uid).toBe(first.player.uid);
    }
    expect(first.player.kind).toBe('account');
    await auth.guest('Second', '10.0.0.8');
    await expect(auth.guest('Third', '10.0.0.8')).rejects.toMatchObject({
      code: ErrorCode.RATE_LIMITED,
    });
  });
});
