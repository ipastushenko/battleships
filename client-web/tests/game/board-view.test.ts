import { describe, expect, it } from 'vitest';

import { lastShots, ownBoardCells, targetBoardCells } from '@/game/board-view';

import { gameView } from '../fixtures/rules';

describe('board view', () => {
  it('marks own ships, hits and sunk ships', () => {
    const game = gameView({
      you: {
        seat: 1,
        nickname: 'Anna',
        rating: null,
        ready: true,
        ships: [
          {
            id: 's1',
            shape: 'I2',
            cells: [
              { x: 0, y: 0 },
              { x: 1, y: 0 },
            ],
          },
          { id: 's2', shape: 'I1', cells: [{ x: 5, y: 5 }] },
        ],
        shotsReceived: [
          { x: 0, y: 0, seq: 1, result: 'hit' },
          { x: 5, y: 5, seq: 2, result: 'sunk' },
          { x: 9, y: 9, seq: 3, result: 'miss' },
        ],
        autoMarked: [{ x: 4, y: 4 }],
      },
    });
    const cells = ownBoardCells(game);
    expect(cells.get('0,0')).toBe('hit');
    expect(cells.get('1,0')).toBe('ship');
    expect(cells.get('5,5')).toBe('sunk');
    expect(cells.get('9,9')).toBe('miss');
    expect(cells.get('4,4')).toBe('marked');
  });

  it('shows on the enemy board only what was found', () => {
    const base = gameView();
    const game = gameView({
      opponent: {
        ...base.opponent,
        shots: [{ x: 3, y: 3, seq: 1, result: 'hit' }],
        sunkShips: [{ id: 's9', shape: 'I1', cells: [{ x: 7, y: 7 }] }],
      },
      moves: [{ seq: 1, x: 3, y: 3, result: 'hit', by: 'you', coord: 'D4' }],
    });
    const cells = targetBoardCells(game);
    expect(cells.get('3,3')).toBe('hit');
    expect(cells.get('7,7')).toBe('sunk');
    expect(cells.size).toBe(2);
    expect(lastShots(game)).toEqual({
      own: null,
      target: expect.objectContaining({ x: 3, y: 3 }) as unknown,
    });
  });
});
