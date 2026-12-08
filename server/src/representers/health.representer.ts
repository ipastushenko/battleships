import { represent, type Representation } from './representation.js';

export interface HealthStatus {
  ok: boolean;
  db: 'up' | 'down';
}

export type HealthBody = Representation<{ status: 'ok' | 'degraded'; db: 'up' | 'down' }>;

export function representHealth(health: HealthStatus): HealthBody {
  return represent({ status: health.ok ? 'ok' : 'degraded', db: health.db });
}
