/**
 * Get Miner Stats Query Handler
 *
 * CQRS query handler for fetching miner statistics.
 */

import type {
  IStatsRepository,
  TimeRange,
  MinerHashrateHistory,
  MinerWorkersSummary,
} from '../../domain';

export interface GetMinerHashrateQuery {
  type: 'GET_MINER_HASHRATE';
  minerId: string;
  range: TimeRange;
}

export interface GetMinerWorkersQuery {
  type: 'GET_MINER_WORKERS';
  minerId: string;
}

export interface MinerStatsResponse {
  hashrate: MinerHashrateHistory | null;
  workers: MinerWorkersSummary | null;
}

export class GetMinerStatsHandler {
  constructor(private readonly statsRepository: IStatsRepository) {}

  async getHashrate(
    query: GetMinerHashrateQuery
  ): Promise<MinerHashrateHistory | null> {
    return this.statsRepository.getMinerHashrateHistory(
      query.minerId,
      query.range
    );
  }

  async getWorkers(
    query: GetMinerWorkersQuery
  ): Promise<MinerWorkersSummary | null> {
    return this.statsRepository.getMinerWorkersSummary(query.minerId);
  }

  async getFullStats(
    minerId: string,
    range: TimeRange
  ): Promise<MinerStatsResponse> {
    const [hashrate, workers] = await Promise.all([
      this.statsRepository.getMinerHashrateHistory(minerId, range),
      this.statsRepository.getMinerWorkersSummary(minerId),
    ]);

    return { hashrate, workers };
  }
}
