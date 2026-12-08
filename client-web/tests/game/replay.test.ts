import { describe, expect, it } from 'vitest';

import { ownBoardCells, targetBoardCells } from '@/game/board-view';
import { replayView } from '@/game/replay';
import type { GameView } from '@/models/game.model';

import { gameView } from '../fixtures/rules';

/** A tiny finished game: you sink a 1-cell ship, the opponent misses, you hit a 2-cell ship. */
function finishedGame(): GameView {
  const base = gameView();
  return gameView({
    status: 'finished',
    winner: 'you',
    finishReason: 'resigned',
    you: {
      ...base.you,
      ships: [{ id: 'm1', shape: 'I1', cells: [{ x: 9, y: 9 }] }],
      shotsReceived: [{ seq: 2, x: 0, y: 9, result: 'miss' }],
      autoMarked: [],
    },
    opponent: {
      ...base.opponent,
      shots: [
        { seq: 1, x: 5, y: 5, result: 'sunk' },
        { seq: 3, x: 0, y: 0, result: 'hit' },
      ],
      sunkShips: [{ id: 'e1', shape: 'I1', cells: [{ x: 5, y: 5 }] }],
      revealedShips: [
        { id: 'e1', shape: 'I1', cells: [{ x: 5, y: 5 }] },
        {
          id: 'e2',
          shape: 'I2',
          cells: [
            { x: 0, y: 0 },
            { x: 1, y: 0 },
          ],
        },
      ],
      autoMarked: [],
    },
    moveCount: 3,
    moves: [
      { seq: 1, x: 5, y: 5, result: 'sunk', by: 'you', coord: 'F6' },
      { seq: 2, x: 0, y: 9, result: 'miss', by: 'opponent', coord: 'A10' },
      { seq: 3, x: 0, y: 0, result: 'hit', by: 'you', coord: 'A1' },
    ],
  });
}

describe('replayView', () => {
  it('starts with untouched boards that still show both fleets', () => {
    const view = replayView(finishedGame(), 0);
    const target = targetBoardCells(view);
    expect(view.moves).toEqual([]);
    expect(target.get('5,5')).toBe('ship');
    expect(target.get('0,0')).toBe('ship');
    expect(ownBoardCells(view).get('0,9')).toBeUndefined();
  });

  it('applies moves in order, with sinking and auto-marked cells around sunk ships', () => {
    const afterOne = targetBoardCells(replayView(finishedGame(), 1));
    expect(afterOne.get('5,5')).toBe('sunk');
    expect(afterOne.get('4,4')).toBe('marked');
    expect(afterOne.get('0,0')).toBe('ship');

    const afterTwo = replayView(finishedGame(), 2);
    expect(ownBoardCells(afterTwo).get('0,9')).toBe('miss');
    expect(targetBoardCells(afterTwo).get('0,0')).toBe('ship');
  });

  it('ends exactly at the final state', () => {
    const game = finishedGame();
    const end = replayView(game, game.moves.length);
    expect(targetBoardCells(end)).toEqual(targetBoardCells(replayView(game, 99)));
    expect(targetBoardCells(end).get('0,0')).toBe('hit');
    expect(end.opponent.sunkShips.map((s) => s.id)).toEqual(['e1']);
  });
});
