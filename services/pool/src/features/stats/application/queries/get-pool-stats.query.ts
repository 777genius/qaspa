/**
 * Get Pool Stats Query Handler
 *
 * CQRS query handler for fetching pool statistics.
 */

import type { IStatsRepository, PoolStatsSnapshot } from '../../domain';

export interface GetPoolStatsQuery {
  type: 'GET_POOL_STATS';
}

export class GetPoolStatsHandler {
  constructor(private readonly statsRepository: IStatsRepository) {}

  async execute(_query: GetPoolStatsQuery): Promise<PoolStatsSnapshot | null> {
    return this.statsRepository.getPoolStats();
  }
}
