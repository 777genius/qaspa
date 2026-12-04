/**
 * Solo Strategy
 *
 * Simple strategy where the block finder gets the full reward (minus pool fee).
 * Current default behavior of the pool.
 */

import type {
  RewardStrategy,
  RewardContext,
  RewardDistribution,
} from './reward-strategy.interface';

// =============================================================================
// SOLO STRATEGY
// =============================================================================

export class SoloStrategy implements RewardStrategy {
  readonly name = 'SOLO';
  readonly description = 'Solo mining - finder gets full reward';

  /**
   * Calculate rewards for solo mining.
   * The block finder receives the entire reward minus pool fee.
   */
  calculateRewards(
    blockReward: bigint,
    poolFeePercent: number,
    context: RewardContext
  ): Promise<RewardDistribution> {
    // Calculate pool fee
    const feeAmount = (blockReward * BigInt(Math.floor(poolFeePercent * 100))) / 10000n;
    const reward = blockReward - feeAmount;

    return Promise.resolve({
      rewards: new Map([[context.finderId, reward]]),
      poolFeeAmount: feeAmount,
      totalDistributed: reward,
      dustAmount: 0n,
      strategyName: this.name,
      metadata: {
        finderId: context.finderId,
      },
    });
  }
}
