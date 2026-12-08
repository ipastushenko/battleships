import type { Selectable } from 'kysely';

import type { PlayersTable } from '../db/schema.js';
import type { Player } from '../models/player.model.js';

import type { Executor } from './executor.js';

type PlayerRecord = Pick<Selectable<PlayersTable>, 'uid' | 'nickname' | 'kind'>;
const PLAYER_COLUMNS = ['uid', 'nickname', 'kind'] as const;

function toPlayer(record: PlayerRecord): Player {
  return { uid: record.uid, nickname: record.nickname, kind: record.kind };
}

/** Data access for players. The Google subject id never leaves this file as part of a model. */
export class PlayerRepository {
  constructor(private readonly db: Executor) {}

  async createGuest(nickname: string, db: Executor = this.db): Promise<Player> {
    const record = await db
      .insertInto('players')
      .values({ nickname, kind: 'guest' })
      .returning(PLAYER_COLUMNS)
      .executeTakeFirstOrThrow();
    return toPlayer(record);
  }

  /** A signed-in account; `externalId` is the Google `sub` (or `dev:<name>` for dev logins). */
  async createAccount(
    nickname: string,
    externalId: string,
    db: Executor = this.db,
  ): Promise<Player> {
    const record = await db
      .insertInto('players')
      .values({ nickname, kind: 'account', google_sub: externalId })
      .returning(PLAYER_COLUMNS)
      .executeTakeFirstOrThrow();
    return toPlayer(record);
  }

  async findByUid(uid: string, db: Executor = this.db): Promise<Player | null> {
    const record = await db
      .selectFrom('players')
      .select(PLAYER_COLUMNS)
      .where('uid', '=', uid)
      .executeTakeFirst();
    return record ? toPlayer(record) : null;
  }

  async findByExternalId(externalId: string, db: Executor = this.db): Promise<Player | null> {
    const record = await db
      .selectFrom('players')
      .select(PLAYER_COLUMNS)
      .where('google_sub', '=', externalId)
      .executeTakeFirst();
    return record ? toPlayer(record) : null;
  }

  /** Turns a guest into an account (keeps the uid, so the guest's games stay theirs). */
  async upgradeToAccount(uid: string, externalId: string, db: Executor = this.db): Promise<Player> {
    const record = await db
      .updateTable('players')
      .set({ kind: 'account', google_sub: externalId })
      .where('uid', '=', uid)
      .where('kind', '=', 'guest')
      .returning(PLAYER_COLUMNS)
      .executeTakeFirstOrThrow();
    return toPlayer(record);
  }

  async findManyByUids(uids: readonly string[], db: Executor = this.db): Promise<Player[]> {
    if (uids.length === 0) return [];
    const records = await db
      .selectFrom('players')
      .select(PLAYER_COLUMNS)
      .where('uid', 'in', [...uids])
      .execute();
    return records.map(toPlayer);
  }

  async updateNickname(uid: string, nickname: string, db: Executor = this.db): Promise<Player> {
    const record = await db
      .updateTable('players')
      .set({ nickname })
      .where('uid', '=', uid)
      .returning(PLAYER_COLUMNS)
      .executeTakeFirstOrThrow();
    return toPlayer(record);
  }

  async touchLastSeen(uid: string, db: Executor = this.db): Promise<void> {
    await db
      .updateTable('players')
      .set({ last_seen_at: new Date() })
      .where('uid', '=', uid)
      .execute();
  }
}
