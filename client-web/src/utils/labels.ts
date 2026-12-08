import type { AiLevel, FinishReason, GameView } from '@/models/game.model';

const SHAPE_NAMES: Record<string, string> = {
  I1: 'Single',
  I2: 'Straight',
  I3: 'Straight',
  L3: 'Corner',
  I4: 'Straight',
  O4: 'Square',
  L4: 'L-shape',
};

/** Friendly name of a ship form; unknown (future) shapes fall back to their id. */
export function shapeName(shape: string): string {
  return SHAPE_NAMES[shape] ?? shape;
}

const AI_LEVEL_NAMES: Record<AiLevel, string> = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };

export function aiLevelName(level: AiLevel): string {
  return AI_LEVEL_NAMES[level];
}

export function opponentName(game: GameView): string {
  if (game.opponent.isComputer) {
    return game.aiLevel ? `Computer (${aiLevelName(game.aiLevel)})` : 'Computer';
  }
  return game.opponent.nickname ?? 'Opponent';
}

const FINISH_TEXT: Record<FinishReason, string> = {
  all_sunk: 'all ships sunk',
  resigned: 'resigned',
  cancelled: 'cancelled',
  abandoned: 'abandoned after a long pause',
  timeout: 'time ran out',
};

export function finishReasonText(reason: FinishReason | null): string {
  return reason ? FINISH_TEXT[reason] : '';
}
