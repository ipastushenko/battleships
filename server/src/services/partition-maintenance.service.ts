import type { Logger } from '../logger.js';
import {
  addMonths,
  PARTITIONED_TABLES,
  partitionName,
  type Month,
  type PartitionRepository,
} from '../repositories/partition.repository.js';

/** Arbitrary constant identifying the maintenance advisory lock. */
const MAINTENANCE_LOCK_KEY = 7_340_001;
const MONTHS_AHEAD = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface PartitionMaintenanceDeps {
  partitions: PartitionRepository;
  logger: Logger;
  now?: () => Date;
}

/**
 * Keeps monthly partitions ahead of time and freezes closed months.
 * History is kept forever: this service never drops or detaches anything.
 */
export class PartitionMaintenanceService {
  private timer: NodeJS.Timeout | undefined;
  private readonly now: () => Date;

  constructor(private readonly deps: PartitionMaintenanceDeps) {
    this.now = deps.now ?? (() => new Date());
  }

  /** Creates partitions for the current month and the next MONTHS_AHEAD months. */
  async ensurePartitions(): Promise<void> {
    const current = this.currentMonth();
    for (let offset = 0; offset <= MONTHS_AHEAD; offset++) {
      const month = addMonths(current, offset);
      for (const table of PARTITIONED_TABLES) {
        await this.deps.partitions.ensureMonthlyPartition(table, month);
      }
    }
  }

  /** One full maintenance run, guarded by an advisory lock. */
  async runOnce(): Promise<void> {
    const ran = await this.deps.partitions.withAdvisoryLock(MAINTENANCE_LOCK_KEY, async () => {
      await this.ensurePartitions();
      await this.freezePreviousMonth();
      await this.checkDefaultPartitions();
    });
    if (!ran)
      this.deps.logger.debug('Partition maintenance skipped: another instance holds the lock');
  }

  /** Runs maintenance daily. The timer does not keep the process alive. */
  startDaily(): void {
    this.timer = setInterval(() => {
      this.runOnce().catch((error: unknown) => {
        this.deps.logger.error({ err: error }, 'Partition maintenance failed');
      });
    }, DAY_MS);
    this.timer.unref();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private currentMonth(): Month {
    const now = this.now();
    return { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1 };
  }

  private async freezePreviousMonth(): Promise<void> {
    const previous = addMonths(this.currentMonth(), -1);
    for (const table of PARTITIONED_TABLES) {
      const name = partitionName(table, previous);
      if (await this.deps.partitions.exists(name)) {
        await this.deps.partitions.vacuumFreeze(name);
      }
    }
  }

  private async checkDefaultPartitions(): Promise<void> {
    for (const table of PARTITIONED_TABLES) {
      const rows = await this.deps.partitions.countDefaultRows(table);
      if (rows > 0) {
        this.deps.logger.error({ table, rows }, 'Rows found in DEFAULT partition');
      }
    }
  }
}
