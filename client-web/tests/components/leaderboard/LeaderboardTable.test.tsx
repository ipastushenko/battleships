import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { LeaderboardTable } from '@/components/leaderboard/LeaderboardTable';
import type { LeaderboardEntry } from '@/models/leaderboard.model';

const row = (rank: number, nickname: string, you = false): LeaderboardEntry => ({
  rank,
  nickname,
  rating: 1500 - rank,
  games: 10,
  winRate: 60,
  you,
});

describe('LeaderboardTable', () => {
  it('highlights your row in the list', () => {
    render(<LeaderboardTable board={{ top: [row(1, 'Ann'), row(2, 'Bob', true)], me: null }} />);
    const current = screen.getByRole('row', { current: true });
    expect(within(current).getByText('Bob (you)')).toBeTruthy();
    expect(screen.getAllByRole('row')).toHaveLength(3); // header + 2
  });

  it('shows your place below the list when you are not in it', () => {
    render(
      <LeaderboardTable
        board={{
          top: [row(1, 'Ann'), row(2, 'Bob')],
          me: { rank: 57, rating: 990, games: 3, winRate: 33 },
        }}
      />,
    );
    const current = screen.getByRole('row', { current: true });
    expect(current.textContent).toBe('57You990333%');
  });

  it('says when nobody is ranked yet', () => {
    render(<LeaderboardTable board={{ top: [], me: null }} />);
    expect(screen.getByText(/No ranked games yet/)).toBeTruthy();
  });
});
