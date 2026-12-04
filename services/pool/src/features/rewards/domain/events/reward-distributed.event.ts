/**
 * Reward Distributed Event
 *
 * Emitted when rewards have been distributed for a confirmed block.
 */

import { BaseDomainEvent } from '../../../../core';
import type { RewardDistribution } from '../../strategies/reward-strategy.interface';

export class RewardDistributedEvent extends BaseDomainEvent {
  readonly eventName = 'reward.distributed';

  constructor(
    /** Block hash that was rewarded */
    readonly blockHash: string,

    /** Block DAA score */
    readonly blockDaaScore: bigint,

    /** Strategy used for distribution */
    readonly strategyName: string,

    /** Distribution details */
    readonly distribution: RewardDistribution,

    /** Time taken to calculate (ms) */
    readonly calculationTimeMs: number
  ) {
    super();
  }

  /**
   * Number of miners who received rewards.
   */
  get minerCount(): number {
    return this.distribution.rewards.size;
  }

  /**
   * Total amount distributed to miners.
   */
  get totalDistributed(): bigint {
    return this.distribution.totalDistributed;
  }
}
