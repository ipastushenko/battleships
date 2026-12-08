import { represent, type Representation } from './representation.js';

interface RowSource {
  playerUid: string;
  nickname: string;
  rank: number;
  rating: number;
  games: number;
  wins: number;
}

export interface LeaderboardSource {
  top: readonly RowSource[];
  me: { rank: number; rating: number; games: number; wins: number } | null;
  viewerUid: string | null;
}

export interface LeaderboardEntryData {
  rank: number;
  nickname: string;
  rating: number;
  games: number;
  /** Share of rated games won, 0–100, rounded. */
  winRate: number;
  /** The viewer's own row (player ids are not published). */
  you: boolean;
}

export type LeaderboardBody = Representation<{
  top: LeaderboardEntryData[];
  me: { rank: number; rating: number; games: number; winRate: number } | null;
}>;

function winRate(wins: number, games: number): number {
  return games === 0 ? 0 : Math.round((wins / games) * 100);
}

export const LeaderboardRepresenter = {
  body(source: LeaderboardSource): LeaderboardBody {
    return represent({
      top: source.top.map((row) => ({
        rank: row.rank,
        nickname: row.nickname,
        rating: row.rating,
        games: row.games,
        winRate: winRate(row.wins, row.games),
        you: row.playerUid === source.viewerUid,
      })),
      me: source.me
        ? {
            rank: source.me.rank,
            rating: source.me.rating,
            games: source.me.games,
            winRate: winRate(source.me.wins, source.me.games),
          }
        : null,
    });
  },
};
