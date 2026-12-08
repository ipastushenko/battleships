import { sql, type Kysely } from 'kysely';

/**
 * Initial schema, designed for large data:
 * - UUID v7 primary keys (time-ordered) that also serve as partition keys;
 * - monthly RANGE partitions on games / game_players / moves (created by
 *   PartitionMaintenanceService), plus a DEFAULT partition as a safety net;
 * - no ON DELETE CASCADE anywhere: history is never deleted by row cascades.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    -- Lower bound UUID for a timestamp: the 48-bit millisecond prefix of UUID v7, rest zero.
    CREATE FUNCTION uuid7_bound(ts timestamptz) RETURNS uuid
      LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
      AS $$ SELECT (lpad(to_hex(floor(extract(epoch FROM ts) * 1000)::bigint), 12, '0')
                    || '00000000000000000000')::uuid $$
  `.execute(db);

  await sql`CREATE TYPE game_status AS ENUM ('waiting','placement','playing','finished','cancelled')`.execute(
    db,
  );
  await sql`CREATE TYPE finish_reason AS ENUM ('all_sunk','resigned','cancelled','abandoned')`.execute(
    db,
  );
  await sql`CREATE TYPE ai_level AS ENUM ('easy','normal','hard')`.execute(db);
  await sql`CREATE TYPE shot_result AS ENUM ('miss','hit','sunk')`.execute(db);

  await sql`
    CREATE TABLE players (
      uid          uuid PRIMARY KEY DEFAULT uuidv7(),
      nickname     varchar(20) NOT NULL,
      token_hash   bytea NOT NULL UNIQUE,
      last_seen_at timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE TABLE games (
      uid           uuid NOT NULL DEFAULT uuidv7(),
      status        game_status NOT NULL DEFAULT 'waiting',
      finish_reason finish_reason,
      rules_version smallint NOT NULL CHECK (rules_version > 0),
      is_public     boolean NOT NULL DEFAULT false,
      ai_level      ai_level,
      winner_seat   smallint CHECK (winner_seat IN (1, 2)),
      version       integer NOT NULL DEFAULT 0,
      creator_ip    inet NOT NULL,
      updated_at    timestamptz NOT NULL DEFAULT now(),
      finished_at   timestamptz,
      state         jsonb COMPRESSION lz4 NOT NULL,
      PRIMARY KEY (uid),
      CHECK ((status IN ('finished','cancelled')) = (finish_reason IS NOT NULL))
    ) PARTITION BY RANGE (uid)
  `.execute(db);

  await sql`
    CREATE TABLE game_players (
      game_uid    uuid NOT NULL REFERENCES games (uid) ON DELETE RESTRICT,
      seat        smallint NOT NULL CHECK (seat IN (1, 2)),
      player_uid  uuid NOT NULL REFERENCES players (uid) ON DELETE RESTRICT,
      seat_hash   bytea NOT NULL,
      is_finished boolean NOT NULL DEFAULT false,
      PRIMARY KEY (game_uid, seat)
    ) PARTITION BY RANGE (game_uid)
  `.execute(db);

  await sql`
    CREATE TABLE moves (
      game_uid   uuid NOT NULL REFERENCES games (uid) ON DELETE RESTRICT,
      seq        smallint NOT NULL CHECK (seq > 0),
      seat       smallint NOT NULL CHECK (seat IN (1, 2)),
      x          smallint NOT NULL CHECK (x >= 0),
      y          smallint NOT NULL CHECK (y >= 0),
      result     shot_result NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (game_uid, seq)
    ) PARTITION BY RANGE (game_uid)
  `.execute(db);

  await sql`
    CREATE TABLE room_codes (
      code     char(6) PRIMARY KEY,
      game_uid uuid NOT NULL UNIQUE
    )
  `.execute(db);

  // Default partitions: only a safety net; monitoring expects them to stay empty.
  await sql`CREATE TABLE games_default PARTITION OF games DEFAULT`.execute(db);
  await sql`CREATE TABLE game_players_default PARTITION OF game_players DEFAULT`.execute(db);
  await sql`CREATE TABLE moves_default PARTITION OF moves DEFAULT`.execute(db);

  // Indexes on partitioned parents are created on every partition automatically.
  await sql`CREATE INDEX games_rate_limit_idx ON games (creator_ip, uid)`.execute(db);
  await sql`
    CREATE INDEX games_quick_match_idx ON games (rules_version, uid)
      WHERE status = 'waiting' AND is_public
  `.execute(db);
  await sql`
    CREATE INDEX games_stale_idx ON games (updated_at)
      WHERE status IN ('waiting','placement','playing')
  `.execute(db);
  await sql`
    CREATE INDEX game_players_history_idx ON game_players (player_uid, game_uid DESC)
      WHERE is_finished
  `.execute(db);
  await sql`
    CREATE INDEX game_players_active_idx ON game_players (player_uid)
      WHERE NOT is_finished
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  // Explicit order instead of CASCADE.
  await sql`DROP TABLE room_codes`.execute(db);
  await sql`DROP TABLE moves`.execute(db);
  await sql`DROP TABLE game_players`.execute(db);
  await sql`DROP TABLE games`.execute(db);
  await sql`DROP TABLE players`.execute(db);
  await sql`DROP TYPE shot_result`.execute(db);
  await sql`DROP TYPE ai_level`.execute(db);
  await sql`DROP TYPE finish_reason`.execute(db);
  await sql`DROP TYPE game_status`.execute(db);
  await sql`DROP FUNCTION uuid7_bound(timestamptz)`.execute(db);
}
