import { httpRequest } from '@/api/http-client';
import type { Leaderboard } from '@/models/leaderboard.model';

export const LEADERBOARD_SIZE = 50;

export const leaderboardService = {
  get(): Promise<Leaderboard> {
    return httpRequest<Leaderboard>(`/leaderboard?limit=${String(LEADERBOARD_SIZE)}`);
  },
};
