import { errors, jwtVerify, SignJWT } from 'jose';

import { AppError } from '../errors/app-error.js';
import { ErrorCode } from '../errors/error-codes.js';
import type { Player, PlayerKind } from '../models/player.model.js';

import type { Clock } from './transaction.js';

const ISSUER = 'battleship';
const AUDIENCE = 'battleship-client';
const ALGORITHM = 'HS256';

export interface AccessClaims {
  playerUid: string;
  kind: PlayerKind;
}

export interface SignedAccessToken {
  token: string;
  expiresInSec: number;
}

function isKind(value: unknown): value is PlayerKind {
  return value === 'guest' || value === 'account';
}

/** Short-lived access tokens (JWT, HS256). Verification never touches the database. */
export class AccessTokenService {
  private readonly key: Uint8Array;

  constructor(
    secret: string,
    private readonly ttlSec: number,
    private readonly clock: Clock,
  ) {
    this.key = new TextEncoder().encode(secret);
  }

  async sign(player: Player): Promise<SignedAccessToken> {
    const now = Math.floor(this.clock().getTime() / 1000);
    const token = await new SignJWT({ kind: player.kind })
      .setProtectedHeader({ alg: ALGORITHM, typ: 'JWT' })
      .setSubject(player.uid)
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setIssuedAt(now)
      .setExpirationTime(now + this.ttlSec)
      .sign(this.key);
    return { token, expiresInSec: this.ttlSec };
  }

  /** Throws TOKEN_EXPIRED for expired tokens (refresh and retry), UNAUTHORIZED otherwise. */
  async verify(token: string): Promise<AccessClaims> {
    try {
      const { payload } = await jwtVerify(token, this.key, {
        issuer: ISSUER,
        audience: AUDIENCE,
        algorithms: [ALGORITHM],
        currentDate: this.clock(),
      });
      if (typeof payload.sub !== 'string' || !isKind(payload.kind)) {
        throw new AppError(ErrorCode.UNAUTHORIZED, 'Invalid access token');
      }
      return { playerUid: payload.sub, kind: payload.kind };
    } catch (error: unknown) {
      if (error instanceof AppError) throw error;
      if (error instanceof errors.JWTExpired) {
        throw new AppError(ErrorCode.TOKEN_EXPIRED, 'Access token expired');
      }
      throw new AppError(ErrorCode.UNAUTHORIZED, 'Invalid access token');
    }
  }
}
