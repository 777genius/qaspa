/**
 * Mock Stats Repository
 *
 * In-memory implementation for testing.
 */

import type {
  IStatsRepository,
  TimeRange,
  PoolStatsSnapshot,
  HashrateDataPoint,
  MinerHashrateHistory,
  MinerWorkersSummary,
  WorkerStatsReadModel,
} from '../../src/features/stats/domain';

export class MockStatsRepository implements IStatsRepository {
  private poolStats: PoolStatsSnapshot | null = null;
  private hashrateHistory: Map<string, HashrateDataPoint[]> = new Map();
  private workersSummary: Map<string, MinerWorkersSummary> = new Map();
  private workerStats: Map<string, WorkerStatsReadModel> = new Map();

  async getPoolStats(): Promise<PoolStatsSnapshot | null> {
    return this.poolStats;
  }

  async getPoolHashrateHistory(_range: TimeRange): Promise<HashrateDataPoint[]> {
    return [];
  }

  async getMinerHashrateHistory(
    minerId: string,
    _range: TimeRange
  ): Promise<MinerHashrateHistory | null> {
    const dataPoints = this.hashrateHistory.get(minerId);
    if (!dataPoints || dataPoints.length === 0) return null;

    const hashrates = dataPoints.map((d) => d.hashrate);
    return {
      minerId,
      dataPoints,
      averageHashrate: hashrates.reduce((a, b) => a + b, 0) / hashrates.length,
      peakHashrate: Math.max(...hashrates),
    };
  }

  async getMinerWorkersSummary(
    minerId: string
  ): Promise<MinerWorkersSummary | null> {
    return this.workersSummary.get(minerId) ?? null;
  }

  async getWorkerStats(
    minerId: string,
    workerName: string
  ): Promise<WorkerStatsReadModel | null> {
    return this.workerStats.get(`${minerId}:${workerName}`) ?? null;
  }

  async getOnlineWorkers(minerId: string): Promise<WorkerStatsReadModel[]> {
    const result: WorkerStatsReadModel[] = [];
    for (const [key, stats] of this.workerStats) {
      if (key.startsWith(`${minerId}:`) && stats.isOnline) {
        result.push(stats);
      }
    }
    return result;
  }

  async getTopMiners(
    limit: number
  ): Promise<Array<{ minerId: string; hashrate: number; workerCount: number }>> {
    const summaries = Array.from(this.workersSummary.values())
      .sort((a, b) => b.totalHashrate - a.totalHashrate)
      .slice(0, limit);

    return summaries.map((s) => ({
      minerId: s.minerId,
      hashrate: s.totalHashrate,
      workerCount: s.totalWorkers,
    }));
  }

  async getPoolMinerCount(): Promise<number> {
    return this.workersSummary.size;
  }

  async getPoolWorkerCount(): Promise<number> {
    return this.workerStats.size;
  }

  // Test helpers
  setPoolStats(stats: PoolStatsSnapshot): void {
    this.poolStats = stats;
  }

  setMinerHashrate(minerId: string, dataPoints: HashrateDataPoint[]): void {
    this.hashrateHistory.set(minerId, dataPoints);
  }

  setWorkersSummary(minerId: string, summary: MinerWorkersSummary): void {
    this.workersSummary.set(minerId, summary);
  }

  setWorkerStats(
    minerId: string,
    workerName: string,
    stats: WorkerStatsReadModel
  ): void {
    this.workerStats.set(`${minerId}:${workerName}`, stats);
  }

  clear(): void {
    this.poolStats = null;
    this.hashrateHistory.clear();
    this.workersSummary.clear();
    this.workerStats.clear();
  }
}
