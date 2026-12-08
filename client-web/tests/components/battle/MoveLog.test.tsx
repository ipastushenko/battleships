import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { MoveLog } from '@/components/battle/MoveLog';

import { gameView } from '../../fixtures/rules';

describe('MoveLog', () => {
  it('lists shots newest first with names and coordinates', () => {
    render(
      <MoveLog
        game={gameView({
          moves: [
            { seq: 1, x: 1, y: 4, result: 'hit', by: 'you', coord: 'B5' },
            { seq: 2, x: 4, y: 6, result: 'miss', by: 'opponent', coord: 'E7' },
          ],
        })}
      />,
    );
    const items = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(items).toEqual(['Boris: E7 — miss', 'You: B5 — hit']);
  });
});
