/**
 * Hashrate Aggregation Job
 *
 * Periodically aggregates hashrate data from worker_stats
 * and saves snapshots to hashrate_history table for charts.
 *
 * Uses Prisma ORM with $executeRaw for complex aggregation query.
 */

import { ScheduledJob } from '../../../core';
import { prisma } from '../../../core/infrastructure';
import { getErrorMessage } from '../../../utils/errors';
import logger from '../../../utils/logger';

export interface HashrateAggregationJobConfig {
  /**
   * Job execution interval in milliseconds
   * Default: 5 minutes
   */
  intervalMs: number;

  /**
   * Aggregation period in minutes (stored in DB for flexibility)
   * Default: 5
   */
  periodMinutes: number;

  /**
   * Data retention in days
   * Default: 30
   */
  retentionDays: number;
}

export interface AggregationResult {
  minersAggregated: number;
  recordsDeleted: number;
}

const DEFAULT_CONFIG: HashrateAggregationJobConfig = {
  intervalMs: 5 * 60 * 1000, // 5 minutes
  periodMinutes: 5,
  retentionDays: 30,
};

export class HashrateAggregationJob extends ScheduledJob {
  readonly jobName = 'HashrateAggregationJob';
  readonly intervalMs: number;

  private readonly periodMinutes: number;
  private readonly retentionDays: number;
  private lastResult: AggregationResult | null = null;

  constructor(config?: Partial<HashrateAggregationJobConfig>) {
    super();
    const mergedConfig = { ...DEFAULT_CONFIG, ...config };
    this.intervalMs = mergedConfig.intervalMs;
    this.periodMinutes = mergedConfig.periodMinutes;
    this.retentionDays = mergedConfig.retentionDays;
  }

  /**
   * Execute hashrate aggregation
   */
  protected async execute(): Promise<void> {
    logger.debug('Running hashrate aggregation');

    try {
      // 1. Aggregate current hashrate per miner from worker_stats
      const aggregated = await this.aggregateHashrates();

      // 2. Cleanup old records
      const deleted = await this.cleanupOldRecords();

      this.lastResult = {
        minersAggregated: aggregated,
        recordsDeleted: deleted,
      };

      if (aggregated > 0) {
        logger.debug(`Hashrate aggregation: ${String(aggregated)} miners recorded`);
      }

      if (deleted > 0) {
        logger.info(`Hashrate cleanup: ${String(deleted)} old records deleted`);
      }
    } catch (error) {
      const errMsg = getErrorMessage(error);
      logger.error(`Hashrate aggregation failed: ${errMsg}`);
      throw error;
    }
  }

  /**
   * Aggregate hashrates from worker_stats into hashrate_history
   *
   * Uses raw SQL for INSERT...SELECT which Prisma doesn't support natively.
   */
  private async aggregateHashrates(): Promise<number> {
    const result = await prisma.$executeRaw`
      INSERT INTO hashrate_history
        (miner_id, hashrate, reported_hashrate, active_workers, shares_count, period_minutes)
      SELECT
        miner_id,
        COALESCE(SUM(hashrate), 0) as hashrate,
        COALESCE(SUM(reported_hashrate), 0) as reported_hashrate,
        COUNT(DISTINCT worker_name) as active_workers,
        COALESCE(SUM(shares_accepted), 0) as shares_count,
        ${this.periodMinutes} as period_minutes
      FROM worker_stats
      WHERE recorded_at > NOW() - INTERVAL '10 minutes'
        AND is_online = TRUE
      GROUP BY miner_id
      HAVING COALESCE(SUM(hashrate), 0) > 0
    `;

    return result;
  }

  /**
   * Delete old hashrate records beyond retention period
   */
  private async cleanupOldRecords(): Promise<number> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - this.retentionDays);

    const result = await prisma.hashrateHistory.deleteMany({
      where: {
        recordedAt: { lt: cutoffDate },
      },
    });

    return result.count;
  }

  /**
   * Get last execution result
   */
  getLastResult(): AggregationResult | null {
    return this.lastResult;
  }
}
