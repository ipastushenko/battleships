import { pino } from 'pino';

import type { Logger } from '../../src/logger.js';

/** A silent logger for tests. */
export function testLogger(): Logger {
  return pino({ level: 'silent' });
}
