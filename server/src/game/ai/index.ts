import type { AiLevel } from '../../models/game.model.js';

import type { AiStrategy } from './ai.types.js';
import { easyStrategy } from './easy.strategy.js';
import { hardStrategy } from './hard.strategy.js';
import { normalStrategy } from './normal.strategy.js';

export type { AiStrategy } from './ai.types.js';

const STRATEGIES: Readonly<Record<AiLevel, AiStrategy>> = {
  easy: easyStrategy,
  normal: normalStrategy,
  hard: hardStrategy,
};

export function getStrategy(level: AiLevel): AiStrategy {
  return STRATEGIES[level];
}
