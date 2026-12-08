import { sql, type Kysely } from 'kysely';

/**
 * Accounts (Google sign-in) with JWT sessions, Elo ratings and ranked games.
 * Same rules as 0001: UUID v7 keys, no ON DELETE CASCADE, history tables partitioned by month.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`CREATE TYPE player_kind AS ENUM ('guest','account')`.execute(db);
  await sql`
    ALTER TABLE players
      ADD COLUMN kind player_kind NOT NULL DEFAULT 'guest',
      ADD COLUMN google_sub varchar(255) UNIQUE,
      DROP COLUMN token_hash,
      -- guests never have a Google identity (dev accounts may lack one)
      ADD CHECK (kind = 'account' OR google_sub IS NULL)
  `.execute(db);

  // refresh sessions (not game history: expired rows are purged)
  await sql`
    CREATE TABLE sessions (
      uid        uuid PRIMARY KEY DEFAULT uuidv7(),
      player_uid uuid NOT NULL REFERENCES players (uid) ON DELETE RESTRICT,
      family_uid uuid NOT NULL,
      token_hash bytea NOT NULL UNIQUE,
      expires_at timestamptz NOT NULL,
      revoked_at timestamptz,
      -- set when the session was rotated (revoked because a newer one replaced it)
      replaced_at timestamptz
    )
  `.execute(db);
  await sql`CREATE INDEX sessions_family_idx ON sessions (family_uid)`.execute(db);
  await sql`CREATE INDEX sessions_expiry_idx ON sessions (expires_at)`.execute(db);
  await sql`CREATE INDEX sessions_player_idx ON sessions (player_uid)`.execute(db);

  await sql`
    CREATE TABLE player_ratings (
      player_uid uuid PRIMARY KEY REFERENCES players (uid) ON DELETE RESTRICT,
      rating     integer NOT NULL DEFAULT 1000 CHECK (rating > 0),
      games      integer NOT NULL DEFAULT 0 CHECK (games >= 0),
      wins       integer NOT NULL DEFAULT 0 CHECK (wins >= 0),
      updated_at timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);
  await sql`
    CREATE INDEX player_ratings_leaderboard_idx ON player_ratings (rating DESC, player_uid)
      WHERE games > 0
  `.execute(db);

  await sql`
    ALTER TABLE games
      ADD COLUMN rated boolean NOT NULL DEFAULT false,
      ADD COLUMN deadline_at timestamptz
  `.execute(db);
  await sql`
    CREATE INDEX games_deadline_idx ON games (deadline_at)
      WHERE rated AND status IN ('placement','playing')
  `.execute(db);
  // usable after this migration's transaction commits; not used inside it
  await sql`ALTER TYPE finish_reason ADD VALUE IF NOT EXISTS 'timeout'`.execute(db);

  await sql`
    CREATE TABLE rating_changes (
      game_uid      uuid NOT NULL REFERENCES games (uid) ON DELETE RESTRICT,
      player_uid    uuid NOT NULL REFERENCES players (uid) ON DELETE RESTRICT,
      rating_before integer NOT NULL,
      rating_after  integer NOT NULL,
      PRIMARY KEY (game_uid, player_uid)
    ) PARTITION BY RANGE (game_uid)
  `.execute(db);
  await sql`CREATE TABLE rating_changes_default PARTITION OF rating_changes DEFAULT`.execute(db);

  await sql`
    CREATE TABLE ranked_queue (
      player_uid uuid PRIMARY KEY REFERENCES players (uid) ON DELETE RESTRICT,
      rating     integer NOT NULL,
      joined_at  timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  // Explicit order instead of CASCADE. Enum values can't be removed: 'timeout' stays in
  // finish_reason (harmless; 0001's down drops the whole type).
  await sql`DROP TABLE ranked_queue`.execute(db);
  await sql`DROP TABLE rating_changes`.execute(db);
  await sql`DROP INDEX games_deadline_idx`.execute(db);
  await sql`ALTER TABLE games DROP COLUMN deadline_at, DROP COLUMN rated`.execute(db);
  await sql`DROP TABLE player_ratings`.execute(db);
  await sql`DROP TABLE sessions`.execute(db);
  // guests had a secret token; it can't be restored, so the column comes back empty-capable
  await sql`
    ALTER TABLE players
      DROP COLUMN google_sub,
      DROP COLUMN kind,
      ADD COLUMN token_hash bytea UNIQUE
  `.execute(db);
  await sql`DROP TYPE player_kind`.execute(db);
}
