/**
 * PPS (Pay Per Share) Strategy
 *
 * Pays a fixed amount per share difficulty unit.
 * Pool takes the variance risk - pays even if no block is found.
 *
 * Note: PPS requires careful pool management to avoid running out of funds.
 */

import type {
  RewardStrategy,
  RewardContext,
  RewardDistribution,
} from './reward-strategy.interface';
import { InvalidConfigError } from './reward-strategy.interface';

// =============================================================================
// CONSTANTS
// =============================================================================

/**
 * Difficulty normalization factor for PPS reward calculation.
 * Share difficulty values can be very large (billions), so we normalize
 * by dividing by this factor before multiplying by share value.
 * This prevents overflow and gives reasonable reward amounts.
 *
 * 1,000,000 = 1M difficulty units per share value
 * Example: difficulty 5M * shareValue 100 sompi / 1M = 500 sompi reward
 */
const DIFFICULTY_NORMALIZATION_FACTOR = 1_000_000n;

// =============================================================================
// CONFIGURATION
// =============================================================================

export interface PpsConfig {
  /** Value per share difficulty unit (in sompi) */
  shareValue: bigint;

  /** Maximum payout per block (to prevent pool drain) */
  maxPayoutPerBlock?: bigint;
}

// =============================================================================
// PPS STRATEGY
// =============================================================================

export class PpsStrategy implements RewardStrategy {
  readonly name = 'PPS';
  readonly description = 'Pay Per Share - fixed payment per share (pool takes risk)';

  constructor(private readonly config: PpsConfig) {
    this.validateConfig();
  }

  /**
   * Validate configuration parameters.
   */
  private validateConfig(): void {
    if (this.config.shareValue <= 0n) {
      throw new InvalidConfigError('shareValue must be positive', 'shareValue');
    }
  }

  /**
   * Calculate rewards using PPS algorithm.
   * Each miner gets paid based on their share count * shareValue.
   */
  calculateRewards(
    blockReward: bigint,
    poolFeePercent: number,
    context: RewardContext
  ): Promise<RewardDistribution> {
    const { minerShares } = context.shares;

    if (minerShares.size === 0) {
      // No shares, return empty distribution
      const feeAmount = (blockReward * BigInt(Math.floor(poolFeePercent * 100))) / 10000n;
      return Promise.resolve({
        rewards: new Map(),
        poolFeeAmount: feeAmount,
        totalDistributed: 0n,
        dustAmount: blockReward - feeAmount,
        strategyName: this.name,
        metadata: { reason: 'no_shares' },
      });
    }

    // Calculate pool fee
    const feeAmount = (blockReward * BigInt(Math.floor(poolFeePercent * 100))) / 10000n;

    // Calculate raw rewards for each miner
    const rewards = new Map<string, bigint>();
    let totalCalculated = 0n;

    for (const [minerId, stats] of minerShares) {
      // reward = (totalDifficulty * shareValue) / normalizationFactor
      // We use difficulty-weighted shares normalized to prevent overflow
      const reward = stats.totalDifficulty * this.config.shareValue / DIFFICULTY_NORMALIZATION_FACTOR;
      rewards.set(minerId, reward);
      totalCalculated += reward;
    }

    // Apply max payout limit if configured
    if (this.config.maxPayoutPerBlock && totalCalculated > this.config.maxPayoutPerBlock) {
      const scaleFactor = this.config.maxPayoutPerBlock * 10000n / totalCalculated;

      // Scale down all rewards
      for (const [minerId, reward] of rewards) {
        const scaled = reward * scaleFactor / 10000n;
        rewards.set(minerId, scaled);
      }

      totalCalculated = this.config.maxPayoutPerBlock;
    }

    // Calculate actual distributed vs block reward
    const distributable = blockReward - feeAmount;
    const dustAmount = distributable > totalCalculated ? distributable - totalCalculated : 0n;

    return Promise.resolve({
      rewards,
      poolFeeAmount: feeAmount,
      totalDistributed: totalCalculated,
      dustAmount,
      strategyName: this.name,
      metadata: {
        shareValue: this.config.shareValue.toString(),
        maxPayoutPerBlock: this.config.maxPayoutPerBlock?.toString(),
        minerCount: minerShares.size,
      },
    });
  }
}
