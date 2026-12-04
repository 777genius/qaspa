/**
 * Stats Repository Interface
 *
 * Read-only repository for statistics queries.
 * Part of CQRS read side.
 */

import type {
  PoolStatsSnapshot,
  HashrateDataPoint,
  MinerHashrateHistory,
  MinerWorkersSummary,
  WorkerStatsReadModel,
} from '../read-models';

export interface TimeRange {
  from: Date;
  to: Date;
}

export interface IStatsRepository {
  // Pool Stats
  getPoolStats(): Promise<PoolStatsSnapshot | null>;
  getPoolHashrateHistory(range: TimeRange): Promise<HashrateDataPoint[]>;

  // Miner Stats
  getMinerHashrateHistory(
    minerId: string,
    range: TimeRange
  ): Promise<MinerHashrateHistory | null>;

  getMinerWorkersSummary(minerId: string): Promise<MinerWorkersSummary | null>;

  // Worker Stats
  getWorkerStats(
    minerId: string,
    workerName: string
  ): Promise<WorkerStatsReadModel | null>;

  getOnlineWorkers(minerId: string): Promise<WorkerStatsReadModel[]>;

  // Aggregations
  getTopMiners(limit: number): Promise<
    Array<{
      minerId: string;
      hashrate: number;
      workerCount: number;
    }>
  >;

  getPoolMinerCount(): Promise<number>;
  getPoolWorkerCount(): Promise<number>;
}
