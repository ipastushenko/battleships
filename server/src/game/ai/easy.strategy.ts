import { pick } from '../random.js';

import type { AiStrategy } from './ai.types.js';
import { analyseTarget } from './target-analysis.js';

/** Easy: a random open cell. */
export const easyStrategy: AiStrategy = {
  chooseShot(ruleset, target, random) {
    return pick(random, analyseTarget(ruleset, target).open);
  },
};
