/**
 * Stats API Service
 *
 * Application service for stats API endpoints.
 * Thin layer between routes and domain repositories.
 */

import type { IStatsRepository, PoolStatsSnapshot } from '../../features/stats';

export interface PoolStatsApiResponse {
  hashrate: number;
  networkHashrate: number | null;
  networkDifficulty: number | null;
  connectedMiners: number;
  activeWorkers: number;
  blocksFound: number;
  blocksConfirmed: number;
  totalPaid: string;
  updatedAt: string;
}

export class StatsApiService {
  constructor(private readonly statsRepository: IStatsRepository) {}

  async getPoolStats(): Promise<PoolStatsApiResponse | null> {
    const stats = await this.statsRepository.getPoolStats();

    if (!stats) return null;

    return this.mapToApiResponse(stats);
  }

  async getTopMiners(
    limit: number = 10
  ): Promise<Array<{ minerId: string; hashrate: number; workerCount: number }>> {
    return this.statsRepository.getTopMiners(limit);
  }

  async getPoolCounts(): Promise<{ miners: number; workers: number }> {
    const [miners, workers] = await Promise.all([
      this.statsRepository.getPoolMinerCount(),
      this.statsRepository.getPoolWorkerCount(),
    ]);

    return { miners, workers };
  }

  private mapToApiResponse(stats: PoolStatsSnapshot): PoolStatsApiResponse {
    return {
      hashrate: stats.hashrate,
      networkHashrate: stats.networkHashrate,
      networkDifficulty: stats.difficulty,
      connectedMiners: stats.miners,
      activeWorkers: stats.workers,
      blocksFound: stats.blocksFound,
      blocksConfirmed: stats.blocksConfirmed,
      totalPaid: stats.totalPaid.toString(),
      updatedAt: stats.updatedAt.toISOString(),
    };
  }
}
