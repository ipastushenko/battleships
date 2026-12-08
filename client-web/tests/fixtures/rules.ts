import type { GameView } from '@/models/game.model';
import type { Rules } from '@/models/rules.model';

/** Rules v1 as the server describes them. */
export const RULES_V1: Rules = {
  version: 1,
  status: 'playable',
  boardSize: 10,
  fleet: [
    { size: 4, count: 1, shapes: ['I4', 'O4', 'L4'] },
    { size: 3, count: 2, shapes: ['I3', 'L3'] },
    { size: 2, count: 3, shapes: ['I2'] },
    { size: 1, count: 4, shapes: ['I1'] },
  ],
  shapes: {
    I4: {
      cells: [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 2, y: 0 },
        { x: 3, y: 0 },
      ],
      allowMirror: false,
    },
    O4: {
      cells: [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 0, y: 1 },
        { x: 1, y: 1 },
      ],
      allowMirror: false,
    },
    L4: {
      cells: [
        { x: 0, y: 0 },
        { x: 0, y: 1 },
        { x: 0, y: 2 },
        { x: 1, y: 2 },
      ],
      allowMirror: true,
    },
    I3: {
      cells: [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 2, y: 0 },
      ],
      allowMirror: false,
    },
    L3: {
      cells: [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 0, y: 1 },
      ],
      allowMirror: false,
    },
    I2: {
      cells: [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
      ],
      allowMirror: false,
    },
    I1: { cells: [{ x: 0, y: 0 }], allowMirror: false },
  },
  noTouch: 'sides-and-corners',
  extraShotOnHit: true,
  autoMarkAroundSunk: true,
};

export function gameView(overrides: Partial<GameView> = {}): GameView {
  return {
    gameUid: 'g1',
    code: null,
    rules: RULES_V1,
    status: 'playing',
    vsComputer: false,
    aiLevel: null,
    rated: false,
    you: {
      seat: 1,
      nickname: 'Anna',
      rating: null,
      ready: true,
      ships: [],
      shotsReceived: [],
      autoMarked: [],
    },
    opponent: {
      nickname: 'Boris',
      rating: null,
      isComputer: false,
      online: true,
      ready: true,
      shots: [],
      autoMarked: [],
      sunkShips: [],
      revealedShips: null,
    },
    turn: 'you',
    winner: null,
    finishReason: null,
    moveCount: 0,
    moves: [],
    clock: null,
    ratingChange: null,
    ...overrides,
  };
}
