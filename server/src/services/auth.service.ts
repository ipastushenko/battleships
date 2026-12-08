import { randomUUID } from 'node:crypto';

import { AppError } from '../errors/app-error.js';
import { ErrorCode } from '../errors/error-codes.js';
import type { Player } from '../models/player.model.js';
import type { Executor } from '../repositories/executor.js';
import type { PlayerRepository } from '../repositories/player.repository.js';
import type { RatingRepository } from '../repositories/rating.repository.js';
import type { SessionRepository, StoredSession } from '../repositories/session.repository.js';
import { generateSecret, hashSecret } from '../utils/crypto.js';
import { nicknameSchema } from '../validators/common.validators.js';

import type { GoogleTokenVerifier } from './google-identity.js';
import type { ReadinessGuard } from './readiness.js';
import type { SignUpLimiter } from './sign-up-limiter.js';
import type { AccessTokenService } from './token.service.js';
import type { Clock, RunInTransaction } from './transaction.js';

const DAY_MS = 24 * 60 * 60 * 1000;
/**
 * A just-rotated refresh token still works this long (without rotating again), so two tabs
 * refreshing at the same moment don't trigger reuse detection and log the player out.
 */
const ROTATION_GRACE_MS = 10_000;
const DEFAULT_NICKNAME = 'Player';
const DEV_ID_PREFIX = 'dev:';

export interface AuthServiceDeps {
  players: PlayerRepository;
  sessions: SessionRepository;
  ratings: RatingRepository;
  tokens: AccessTokenService;
  /** null when Google sign-in is not configured. */
  google: GoogleTokenVerifier | null;
  devLoginEnabled: boolean;
  refreshTtlDays: number;
  signUpLimiter: SignUpLimiter;
  runInTransaction: RunInTransaction;
  readiness: ReadinessGuard;
  clock: Clock;
}

export interface IssuedSession {
  player: Player;
  accessToken: string;
  accessTokenExpiresInSec: number;
  /** New refresh token to store; null when the current one stays (rotation grace). */
  refresh: { token: string; expiresAt: Date } | null;
}

/** Turns any display name from an identity provider into a valid nickname. */
function safeNickname(name: string | null): string {
  const parsed = nicknameSchema.safeParse((name ?? '').slice(0, 20));
  return parsed.success ? parsed.data : DEFAULT_NICKNAME;
}

/**
 * Sign-in and sessions. Access tokens are short-lived JWTs; refresh tokens are random secrets
 * stored hashed, rotated on every use, with reuse detection per session family.
 */
export class AuthService {
  constructor(private readonly deps: AuthServiceDeps) {}

  /** The player behind an access token (TOKEN_EXPIRED / UNAUTHORIZED otherwise). */
  async authenticate(accessToken: string, db?: Executor): Promise<Player> {
    this.deps.readiness.assertReady();
    const claims = await this.deps.tokens.verify(accessToken);
    const player = await this.deps.players.findByUid(claims.playerUid, db);
    if (!player) throw new AppError(ErrorCode.UNAUTHORIZED, 'Unknown player');
    return player;
  }

  /** A new guest: plays unrated games, can upgrade to an account later. */
  async guest(nickname: string, ip: string): Promise<IssuedSession> {
    this.deps.readiness.assertReady();
    this.deps.signUpLimiter.hit(ip);
    const created = await this.deps.runInTransaction(async (tx) => {
      const player = await this.deps.players.createGuest(nickname, tx);
      return { player, refresh: await this.createSession(tx, player.uid, randomUUID()) };
    });
    return this.issue(created.player, created.refresh);
  }

  /**
   * Google sign-in. A known Google account signs in; otherwise the current guest (if any)
   * becomes the account, keeping their games; otherwise a new account is created.
   */
  async google(credential: string, currentAccessToken?: string): Promise<IssuedSession> {
    this.deps.readiness.assertReady();
    if (!this.deps.google) {
      throw new AppError(ErrorCode.FEATURE_DISABLED, 'Google sign-in is not configured');
    }
    const identity = await this.deps.google.verify(credential);
    return this.signInExternal(identity.sub, safeNickname(identity.givenName), currentAccessToken);
  }

  /** Development only: an account without Google, identified by its nickname. */
  async dev(nickname: string, ip: string, currentAccessToken?: string): Promise<IssuedSession> {
    this.deps.readiness.assertReady();
    if (!this.deps.devLoginEnabled) {
      throw new AppError(ErrorCode.FEATURE_DISABLED, 'Dev sign-in is disabled');
    }
    const externalId = `${DEV_ID_PREFIX}${nickname.toLowerCase()}`;
    // only creating an account counts against the sign-up limit, not signing in again
    if (!(await this.deps.players.findByExternalId(externalId))) this.deps.signUpLimiter.hit(ip);
    return this.signInExternal(externalId, nickname, currentAccessToken);
  }

  /** Exchanges a refresh token for a new access token (and a rotated refresh token). */
  async refresh(refreshToken: string): Promise<IssuedSession> {
    this.deps.readiness.assertReady();
    const now = this.deps.clock();
    const session = await this.deps.sessions.findByTokenHash(hashSecret(refreshToken));
    if (!session || session.expiresAt <= now) throw this.expired();
    if (session.revokedAt) return this.graceOrReuse(session, now);

    const rotated = await this.deps.runInTransaction(async (tx) => {
      if (!(await this.deps.sessions.rotate(session.uid, now, tx))) return null;
      const player = await this.deps.players.findByUid(session.playerUid, tx);
      if (!player) throw this.expired();
      return { player, refresh: await this.createSession(tx, player.uid, session.familyUid) };
    });
    if (rotated) return this.issue(rotated.player, rotated.refresh);

    // another request rotated it a moment ago: read what happened and apply the grace rule
    const current = await this.deps.sessions.findByTokenHash(hashSecret(refreshToken));
    if (!current) throw this.expired();
    return this.graceOrReuse(current, now);
  }

  /** Ends the session family of this refresh token. Returns the player, if one was found. */
  async logout(refreshToken: string): Promise<string | null> {
    this.deps.readiness.assertReady();
    const session = await this.deps.sessions.findByTokenHash(hashSecret(refreshToken));
    if (!session) return null;
    await this.deps.sessions.revokeFamily(session.familyUid, this.deps.clock());
    return session.playerUid;
  }

  /** Deletes long-expired sessions (housekeeping). */
  async purgeExpiredSessions(): Promise<number> {
    return this.deps.sessions.purgeExpired(this.deps.clock());
  }

  private async signInExternal(
    externalId: string,
    nickname: string,
    currentAccessToken: string | undefined,
  ): Promise<IssuedSession> {
    // a guest upgrading must present a valid token; check it before opening the transaction
    const current = currentAccessToken ? await this.authenticate(currentAccessToken) : null;
    const signedIn = await this.deps.runInTransaction(async (tx) => {
      let player = await this.deps.players.findByExternalId(externalId, tx);
      if (!player) {
        player =
          current?.kind === 'guest'
            ? await this.deps.players.upgradeToAccount(current.uid, externalId, tx)
            : await this.deps.players.createAccount(nickname, externalId, tx);
        await this.deps.ratings.ensure(player.uid, tx);
      }
      return { player, refresh: await this.createSession(tx, player.uid, randomUUID()) };
    });
    return this.issue(signedIn.player, signedIn.refresh);
  }

  private async graceOrReuse(session: StoredSession, now: Date): Promise<IssuedSession> {
    const justRotated =
      session.replacedAt !== null &&
      now.getTime() - session.replacedAt.getTime() < ROTATION_GRACE_MS;
    if (justRotated && (await this.deps.sessions.hasActiveInFamily(session.familyUid, now))) {
      const player = await this.deps.players.findByUid(session.playerUid);
      if (player) return this.issue(player, null);
    }
    // an old token used again: treat it as stolen and end every session of this family
    await this.deps.sessions.revokeFamily(session.familyUid, now);
    throw this.expired();
  }

  private async createSession(
    tx: Executor,
    playerUid: string,
    familyUid: string,
  ): Promise<{ token: string; expiresAt: Date }> {
    const token = generateSecret();
    const expiresAt = new Date(this.deps.clock().getTime() + this.deps.refreshTtlDays * DAY_MS);
    await this.deps.sessions.create(
      { playerUid, familyUid, tokenHash: hashSecret(token), expiresAt },
      tx,
    );
    return { token, expiresAt };
  }

  private async issue(
    player: Player,
    refresh: { token: string; expiresAt: Date } | null,
  ): Promise<IssuedSession> {
    const access = await this.deps.tokens.sign(player);
    return {
      player,
      accessToken: access.token,
      accessTokenExpiresInSec: access.expiresInSec,
      refresh,
    };
  }

  private expired(): AppError {
    return new AppError(
      ErrorCode.SESSION_EXPIRED,
      'Your session has expired, please sign in again',
    );
  }
}
