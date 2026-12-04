/**
 * Pool Stats Recording Job
 *
 * Records pool-wide statistics to pool_stats table periodically.
 * Includes aggregate data from stratum server and database.
 *
 * This provides historical pool statistics for dashboard.
 */

import { ScheduledJob } from '../../../core';
import { prisma } from '../../../core/infrastructure';
import type { StratumServer } from '../../../stratum';
import { getErrorMessage } from '../../../utils/errors';
import logger from '../../../utils/logger';

export interface PoolStatsRecordingJobConfig {
  /**
   * Job execution interval in milliseconds
   * Default: 5 minutes
   */
  intervalMs: number;

  /**
   * Network ID for this pool
   */
  networkId: string;
}

export interface PoolStatsRecordingResult {
  recorded: boolean;
  poolHashrate: number;
  connectedMiners: number;
  activeWorkers: number;
}

const DEFAULT_INTERVAL_MS = 300_000; // 5 minutes

export class PoolStatsRecordingJob extends ScheduledJob {
  readonly jobName = 'PoolStatsRecordingJob';
  readonly intervalMs: number;

  private readonly networkId: string;
  private lastResult: PoolStatsRecordingResult | null = null;

  // Cumulative counters (reset on service restart)
  private cumulativeSharesAccepted = 0;
  private cumulativeSharesRejected = 0;

  constructor(
    private readonly stratumServer: StratumServer,
    config: PoolStatsRecordingJobConfig
  ) {
    super();
    this.intervalMs = config.intervalMs ?? DEFAULT_INTERVAL_MS;
    this.networkId = config.networkId;
  }

  /**
   * Execute pool stats recording
   */
  protected async execute(): Promise<void> {
    logger.debug('Recording pool stats');

    try {
      // Get stratum server stats
      const stratumStats = this.stratumServer.getStats();

      // Count active workers (unique miner+worker pairs)
      const connections = this.stratumServer.getConnections();
      const activeWorkers = new Set<string>();
      for (const conn of connections) {
        if (conn.isAuthorized && conn.payoutAddress) {
          const workerName = conn.workerName ?? 'default';
          activeWorkers.add(`${conn.payoutAddress}:${workerName}`);
        }
      }

      // Get block counts and total paid from database
      const [blocksFound, blocksConfirmed, totalPaidResult] = await Promise.all([
        prisma.block.count(),
        prisma.block.count({ where: { status: 'CONFIRMED' } }),
        prisma.stealthPayout.aggregate({
          where: { status: 'CONFIRMED' },
          _sum: { amount: true },
        }),
      ]);

      const totalPaid = totalPaidResult._sum.amount ?? 0n;

      // Create pool stats record
      await prisma.poolStats.create({
        data: {
          networkId: this.networkId,
          networkHashrate: null, // Network hashrate requires additional RPC calls
          networkDifficulty: null, // Network difficulty requires additional RPC calls
          poolHashrate: stratumStats.estimatedHashrate,
          connectedMiners: stratumStats.authorizedMiners,
          activeWorkers: activeWorkers.size,
          sharesAccepted: this.cumulativeSharesAccepted,
          sharesRejected: this.cumulativeSharesRejected,
          blocksFound,
          blocksConfirmed,
          totalPaid,
        },
      });

      this.lastResult = {
        recorded: true,
        poolHashrate: stratumStats.estimatedHashrate,
        connectedMiners: stratumStats.authorizedMiners,
        activeWorkers: activeWorkers.size,
      };

      const hashrateGHs = Math.round(stratumStats.estimatedHashrate / 1e9);
      logger.debug(
        `Pool stats recorded: hashrate=${String(hashrateGHs)} GH/s, miners=${String(stratumStats.authorizedMiners)}, workers=${String(activeWorkers.size)}`
      );
    } catch (error) {
      const errMsg = getErrorMessage(error);
      logger.error(`Pool stats recording failed: ${errMsg}`);
      throw error;
    }
  }

  /**
   * Record share submission (called from share handler)
   * Increments cumulative counters for pool stats
   */
  recordShare(accepted: boolean): void {
    if (accepted) {
      this.cumulativeSharesAccepted++;
    } else {
      this.cumulativeSharesRejected++;
    }
  }

  /**
   * Get last execution result
   */
  getLastResult(): PoolStatsRecordingResult | null {
    return this.lastResult;
  }

  /**
   * Get current share counters
   */
  getShareCounters(): { accepted: number; rejected: number } {
    return {
      accepted: this.cumulativeSharesAccepted,
      rejected: this.cumulativeSharesRejected,
    };
  }
}
