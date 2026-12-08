import type { ColumnType, Generated } from 'kysely';

/*
 * Database records: exactly the table columns (snake_case), secrets included.
 * Only repositories/ may use these types; everything else works with models/.
 */

export type GameStatusDb = 'waiting' | 'placement' | 'playing' | 'finished' | 'cancelled';
export type FinishReasonDb = 'all_sunk' | 'resigned' | 'cancelled' | 'abandoned' | 'timeout';
export type PlayerKindDb = 'guest' | 'account';
export type AiLevelDb = 'easy' | 'normal' | 'hard';
export type ShotResultDb = 'miss' | 'hit' | 'sunk';

/** jsonb: read as parsed JSON, written as a JSON string. */
type Jsonb = ColumnType<unknown, string, string>;

export interface PlayersTable {
  uid: Generated<string>;
  nickname: string;
  kind: Generated<PlayerKindDb>;
  google_sub: string | null;
  last_seen_at: Generated<Date>;
}

export interface SessionsTable {
  uid: Generated<string>;
  player_uid: string;
  family_uid: string;
  token_hash: Buffer;
  expires_at: Date;
  revoked_at: Date | null;
  replaced_at: Date | null;
}

export interface PlayerRatingsTable {
  player_uid: string;
  rating: Generated<number>;
  games: Generated<number>;
  wins: Generated<number>;
  updated_at: Generated<Date>;
}

export interface RatingChangesTable {
  game_uid: string;
  player_uid: string;
  rating_before: number;
  rating_after: number;
}

export interface RankedQueueTable {
  player_uid: string;
  rating: number;
  joined_at: Generated<Date>;
}

export interface GamesTable {
  uid: Generated<string>;
  status: Generated<GameStatusDb>;
  finish_reason: FinishReasonDb | null;
  rules_version: number;
  is_public: Generated<boolean>;
  ai_level: AiLevelDb | null;
  winner_seat: number | null;
  version: Generated<number>;
  creator_ip: string;
  updated_at: Generated<Date>;
  finished_at: Date | null;
  state: Jsonb;
  rated: Generated<boolean>;
  deadline_at: Date | null;
}

export interface GamePlayersTable {
  game_uid: string;
  seat: number;
  player_uid: string;
  seat_hash: Buffer;
  is_finished: Generated<boolean>;
}

export interface MovesTable {
  game_uid: string;
  seq: number;
  seat: number;
  x: number;
  y: number;
  result: ShotResultDb;
  created_at: Generated<Date>;
}

export interface RoomCodesTable {
  code: string;
  game_uid: string;
}

export interface Database {
  players: PlayersTable;
  games: GamesTable;
  game_players: GamePlayersTable;
  moves: MovesTable;
  room_codes: RoomCodesTable;
  sessions: SessionsTable;
  player_ratings: PlayerRatingsTable;
  rating_changes: RatingChangesTable;
  ranked_queue: RankedQueueTable;
}
