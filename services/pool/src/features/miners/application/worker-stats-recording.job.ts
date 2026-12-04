/**
 * Worker Stats Recording Job
 *
 * Records current worker statistics from Stratum connections
 * to worker_stats table periodically.
 *
 * This provides source data for HashrateAggregationJob which
 * aggregates worker_stats into hashrate_history for charts.
 */

import { ScheduledJob } from '../../../core';
import { prisma } from '../../../core/infrastructure';
import type { StratumServer } from '../../../stratum';
import { getErrorMessage } from '../../../utils/errors';
import logger from '../../../utils/logger';

export interface WorkerStatsRecordingJobConfig {
  /**
   * Job execution interval in milliseconds
   * Default: 1 minute
   */
  intervalMs: number;

  /**
   * Consider worker offline if no share for this duration (ms)
   * Default: 5 minutes
   */
  offlineThresholdMs: number;
}

export interface WorkerStatsRecordingResult {
  workersRecorded: number;
  workersOffline: number;
}

const DEFAULT_CONFIG: WorkerStatsRecordingJobConfig = {
  intervalMs: 60_000, // 1 minute
  offlineThresholdMs: 300_000, // 5 minutes
};

export class WorkerStatsRecordingJob extends ScheduledJob {
  readonly jobName = 'WorkerStatsRecordingJob';
  readonly intervalMs: number;

  private readonly offlineThresholdMs: number;
  private lastResult: WorkerStatsRecordingResult | null = null;

  constructor(
    private readonly stratumServer: StratumServer,
    config?: Partial<WorkerStatsRecordingJobConfig>
  ) {
    super();
    const mergedConfig = { ...DEFAULT_CONFIG, ...config };
    this.intervalMs = mergedConfig.intervalMs;
    this.offlineThresholdMs = mergedConfig.offlineThresholdMs;
  }

  /**
   * Execute worker stats recording
   */
  protected async execute(): Promise<void> {
    logger.debug('Recording worker stats');

    const result: WorkerStatsRecordingResult = {
      workersRecorded: 0,
      workersOffline: 0,
    };

    try {
      const connections = this.stratumServer.getConnections();
      const now = Date.now();

      // Collect stats from all authorized connections
      const statsToCreate: Array<{
        minerId: string;
        workerName: string;
        hashrate: number;
        reportedHashrate: number | null;
        sharesAccepted: number;
        sharesRejected: number;
        currentDifficulty: number;
        isOnline: boolean;
        lastShareAt: Date | null;
      }> = [];

      for (const conn of connections) {
        // Skip unauthorized connections
        if (!conn.isAuthorized || !conn.payoutAddress) {
          continue;
        }

        const minerId = conn.payoutAddress;
        const workerName = conn.workerName ?? 'default';

        // Calculate rejected shares (submitted - accepted)
        const sharesRejected = Math.max(0, conn.sharesSubmitted - conn.sharesAccepted);

        // Check if worker is active (had share recently)
        const isOnline =
          conn.lastShareTime > 0 && now - conn.lastShareTime < this.offlineThresholdMs;

        if (!isOnline) {
          result.workersOffline++;
        }

        statsToCreate.push({
          minerId,
          workerName,
          hashrate: conn.estimatedHashrate,
          reportedHashrate: null, // Miner-reported hashrate not available via Stratum
          sharesAccepted: conn.sharesAccepted,
          sharesRejected,
          currentDifficulty: conn.difficulty,
          isOnline,
          lastShareAt: conn.lastShareTime > 0 ? new Date(conn.lastShareTime) : null,
        });

        result.workersRecorded++;
      }

      // Batch insert worker stats
      if (statsToCreate.length > 0) {
        await prisma.workerStats.createMany({
          data: statsToCreate,
        });
      }

      this.lastResult = result;

      if (result.workersRecorded > 0) {
        logger.debug(
          `Worker stats recorded: ${String(result.workersRecorded)} workers (${String(result.workersOffline)} offline)`
        );
      }
    } catch (error) {
      const errMsg = getErrorMessage(error);
      logger.error(`Worker stats recording failed: ${errMsg}`);
      throw error;
    }
  }

  /**
   * Get last execution result
   */
  getLastResult(): WorkerStatsRecordingResult | null {
    return this.lastResult;
  }
}
