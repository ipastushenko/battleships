import type { Executor } from './executor.js';

export interface StoredSession {
  uid: string;
  playerUid: string;
  familyUid: string;
  expiresAt: Date;
  revokedAt: Date | null;
  /** When it was rotated (replaced by a newer session); null if revoked otherwise. */
  replacedAt: Date | null;
}

/** Refresh sessions. Only hashes of refresh tokens are stored. */
export class SessionRepository {
  constructor(private readonly db: Executor) {}

  async create(
    input: { playerUid: string; familyUid: string; tokenHash: Buffer; expiresAt: Date },
    db: Executor = this.db,
  ): Promise<void> {
    await db
      .insertInto('sessions')
      .values({
        player_uid: input.playerUid,
        family_uid: input.familyUid,
        token_hash: input.tokenHash,
        expires_at: input.expiresAt,
      })
      .execute();
  }

  async findByTokenHash(tokenHash: Buffer, db: Executor = this.db): Promise<StoredSession | null> {
    const row = await db
      .selectFrom('sessions')
      .select(['uid', 'player_uid', 'family_uid', 'expires_at', 'revoked_at', 'replaced_at'])
      .where('token_hash', '=', tokenHash)
      .executeTakeFirst();
    return row
      ? {
          uid: row.uid,
          playerUid: row.player_uid,
          familyUid: row.family_uid,
          expiresAt: row.expires_at,
          revokedAt: row.revoked_at,
          replacedAt: row.replaced_at,
        }
      : null;
  }

  /** Marks a session as rotated, if still active; false when someone else got there first. */
  async rotate(uid: string, at: Date, db: Executor = this.db): Promise<boolean> {
    const result = await db
      .updateTable('sessions')
      .set({ revoked_at: at, replaced_at: at })
      .where('uid', '=', uid)
      .where('revoked_at', 'is', null)
      .executeTakeFirst();
    return result.numUpdatedRows > 0n;
  }

  async revokeFamily(familyUid: string, at: Date, db: Executor = this.db): Promise<void> {
    await db
      .updateTable('sessions')
      .set({ revoked_at: at })
      .where('family_uid', '=', familyUid)
      .where('revoked_at', 'is', null)
      .execute();
  }

  async hasActiveInFamily(familyUid: string, now: Date, db: Executor = this.db): Promise<boolean> {
    const row = await db
      .selectFrom('sessions')
      .select('uid')
      .where('family_uid', '=', familyUid)
      .where('revoked_at', 'is', null)
      .where('expires_at', '>', now)
      .executeTakeFirst();
    return row !== undefined;
  }

  /** Deletes sessions that expired before `before` (sessions are not game history). */
  async purgeExpired(before: Date, db: Executor = this.db): Promise<number> {
    const result = await db
      .deleteFrom('sessions')
      .where('expires_at', '<', before)
      .executeTakeFirst();
    return Number(result.numDeletedRows);
  }
}
