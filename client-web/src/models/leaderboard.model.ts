export interface LeaderboardEntry {
  rank: number;
  nickname: string;
  rating: number;
  games: number;
  /** 0–100 */
  winRate: number;
  you: boolean;
}

export interface Leaderboard {
  top: LeaderboardEntry[];
  /** Your place, if you have played rated games. */
  me: { rank: number; rating: number; games: number; winRate: number } | null;
}
