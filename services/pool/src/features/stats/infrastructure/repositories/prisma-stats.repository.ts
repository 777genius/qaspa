/**
 * Prisma Stats Repository
 *
 * Implements IStatsRepository using Prisma ORM.
 * Read-only repository for CQRS read side.
 */

import type { PrismaClient, WorkerStats } from '@prisma/client';
import type {
  IStatsRepository,
  TimeRange,
  PoolStatsSnapshot,
  HashrateDataPoint,
  MinerHashrateHistory,
  MinerWorkersSummary,
  WorkerStatsReadModel,
  WorkerSummary,
} from '../../domain';

export class PrismaStatsRepository implements IStatsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  // ==========================================================================
  // Pool Stats
  // ==========================================================================

  async getPoolStats(): Promise<PoolStatsSnapshot | null> {
    const stats = await this.prisma.poolStats.findFirst({
      orderBy: { recordedAt: 'desc' },
    });

    if (!stats) return null;

    return {
      hashrate: stats.poolHashrate,
      networkHashrate: stats.networkHashrate,
      difficulty: stats.networkDifficulty,
      miners: stats.connectedMiners,
      workers: stats.activeWorkers,
      blocksFound: stats.blocksFound,
      blocksConfirmed: stats.blocksConfirmed,
      totalPaid: stats.totalPaid,
      updatedAt: stats.recordedAt,
    };
  }

  async getPoolHashrateHistory(range: TimeRange): Promise<HashrateDataPoint[]> {
    const records = await this.prisma.poolStats.findMany({
      where: {
        recordedAt: {
          gte: range.from,
          lte: range.to,
        },
      },
      orderBy: { recordedAt: 'asc' },
      select: {
        recordedAt: true,
        poolHashrate: true,
      },
    });

    return records.map((r) => ({
      recordedAt: r.recordedAt,
      hashrate: r.poolHashrate,
    }));
  }

  // ==========================================================================
  // Miner Stats
  // ==========================================================================

  async getMinerHashrateHistory(
    minerId: string,
    range: TimeRange
  ): Promise<MinerHashrateHistory | null> {
    const records = await this.prisma.hashrateHistory.findMany({
      where: {
        minerId,
        recordedAt: {
          gte: range.from,
          lte: range.to,
        },
      },
      orderBy: { recordedAt: 'asc' },
    });

    if (records.length === 0) return null;

    const dataPoints: HashrateDataPoint[] = records.map((r) => ({
      recordedAt: r.recordedAt,
      hashrate: r.hashrate,
    }));

    const hashrates = records.map((r) => r.hashrate);
    const averageHashrate =
      hashrates.reduce((sum, h) => sum + h, 0) / hashrates.length;
    const peakHashrate = Math.max(...hashrates);

    return {
      minerId,
      dataPoints,
      averageHashrate,
      peakHashrate,
    };
  }

  async getMinerWorkersSummary(
    minerId: string
  ): Promise<MinerWorkersSummary | null> {
    // Get latest worker stats for each worker
    const workers = await this.prisma.$queryRaw<WorkerStats[]>`
      SELECT DISTINCT ON (worker_name) *
      FROM worker_stats
      WHERE miner_id = ${minerId}
      ORDER BY worker_name, recorded_at DESC
    `;

    if (workers.length === 0) return null;

    const workerSummaries: WorkerSummary[] = workers.map((w) => {
      const totalShares = w.sharesAccepted + w.sharesRejected;
      const acceptRate = totalShares > 0 ? w.sharesAccepted / totalShares : 1;

      return {
        workerName: w.workerName,
        hashrate: w.hashrate,
        isOnline: w.isOnline,
        acceptRate,
        lastActivity: w.lastShareAt,
      };
    });

    const onlineWorkers = workers.filter((w) => w.isOnline).length;
    const totalHashrate = workers.reduce((sum, w) => sum + w.hashrate, 0);

    return {
      minerId,
      totalWorkers: workers.length,
      onlineWorkers,
      totalHashrate,
      workers: workerSummaries,
    };
  }

  // ==========================================================================
  // Worker Stats
  // ==========================================================================

  async getWorkerStats(
    minerId: string,
    workerName: string
  ): Promise<WorkerStatsReadModel | null> {
    // Get latest stats for this worker
    const worker = await this.prisma.workerStats.findFirst({
      where: { minerId, workerName },
      orderBy: { recordedAt: 'desc' },
    });

    if (!worker) return null;

    return this.mapWorkerStats(worker);
  }

  async getOnlineWorkers(minerId: string): Promise<WorkerStatsReadModel[]> {
    // Get latest stats for online workers
    const workers = await this.prisma.$queryRaw<WorkerStats[]>`
      SELECT DISTINCT ON (worker_name) *
      FROM worker_stats
      WHERE miner_id = ${minerId} AND is_online = true
      ORDER BY worker_name, recorded_at DESC
    `;

    return workers.map((w) => this.mapWorkerStats(w));
  }

  // ==========================================================================
  // Aggregations
  // ==========================================================================

  async getTopMiners(
    limit: number
  ): Promise<Array<{ minerId: string; hashrate: number; workerCount: number }>> {
    // Get latest hashrate for each miner from hashrate_history
    const results = await this.prisma.$queryRaw<
      Array<{ miner_id: string; hashrate: number; worker_count: bigint }>
    >`
      WITH latest_hashrate AS (
        SELECT DISTINCT ON (miner_id) miner_id, hashrate, active_workers
        FROM hashrate_history
        ORDER BY miner_id, recorded_at DESC
      )
      SELECT miner_id, hashrate, active_workers as worker_count
      FROM latest_hashrate
      WHERE hashrate > 0
      ORDER BY hashrate DESC
      LIMIT ${limit}
    `;

    return results.map((r) => ({
      minerId: r.miner_id,
      hashrate: r.hashrate,
      workerCount: Number(r.worker_count),
    }));
  }

  async getPoolMinerCount(): Promise<number> {
    // Count distinct miners with recent activity
    const result = await this.prisma.$queryRaw<[{ count: bigint }]>`
      SELECT COUNT(DISTINCT miner_id) as count
      FROM hashrate_history
      WHERE recorded_at > NOW() - INTERVAL '1 hour'
    `;

    return Number(result[0].count);
  }

  async getPoolWorkerCount(): Promise<number> {
    // Count online workers from latest stats
    const result = await this.prisma.$queryRaw<[{ count: bigint }]>`
      WITH latest_workers AS (
        SELECT DISTINCT ON (miner_id, worker_name) is_online
        FROM worker_stats
        ORDER BY miner_id, worker_name, recorded_at DESC
      )
      SELECT COUNT(*) as count
      FROM latest_workers
      WHERE is_online = true
    `;

    return Number(result[0].count);
  }

  // ==========================================================================
  // Private Helpers
  // ==========================================================================

  private mapWorkerStats(worker: WorkerStats): WorkerStatsReadModel {
    return {
      id: worker.id,
      minerId: worker.minerId,
      workerName: worker.workerName,
      hashrate: worker.hashrate,
      reportedHashrate: worker.reportedHashrate,
      sharesAccepted: worker.sharesAccepted,
      sharesRejected: worker.sharesRejected,
      currentDifficulty: worker.currentDifficulty,
      isOnline: worker.isOnline,
      lastShareAt: worker.lastShareAt,
      recordedAt: worker.recordedAt,
    };
  }
}
