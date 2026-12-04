/**
 * PPLNS (Pay Per Last N Shares) Strategy
 *
 * Distributes rewards based on share contribution in a sliding window.
 * Most fair method for consistent miners.
 */

import type {
  RewardStrategy,
  RewardContext,
  RewardDistribution,
  Share,
  MinerShareStats,
} from './reward-strategy.interface';
import { InvalidConfigError } from './reward-strategy.interface';

// =============================================================================
// CONFIGURATION
// =============================================================================

export interface PplnsConfig {
  /** Number of shares in the window (N) */
  windowSize: number;

  /** Minimum shares required before using PPLNS (fallback to SOLO) */
  minSharesForPplns: number;
}

const DEFAULT_CONFIG: PplnsConfig = {
  windowSize: 100000,
  minSharesForPplns: 10,
};

// =============================================================================
// SHARE REPOSITORY INTERFACE
// =============================================================================

export interface ShareRepository {
  /**
   * Get last N valid shares before the given DAA score.
   */
  getLastNShares(windowSize: number, maxDaaScore: bigint): Promise<Share[]>;

  /**
   * Get aggregated share stats using database function (more efficient).
   */
  getShareWindowAggregated(
    maxDaaScore: bigint,
    windowSize: number
  ): Promise<Map<string, { shareCount: number; totalDifficulty: bigint }>>;
}

// =============================================================================
// PPLNS STRATEGY
// =============================================================================

export class PplnsStrategy implements RewardStrategy {
  readonly name = 'PPLNS';
  readonly description = 'Pay Per Last N Shares - reward based on share contribution in sliding window';

  private readonly config: PplnsConfig;

  constructor(
    config: Partial<PplnsConfig>,
    private readonly shareRepo: ShareRepository
  ) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.validateConfig();
  }

  /**
   * Validate configuration parameters.
   */
  private validateConfig(): void {
    if (this.config.windowSize < 1) {
      throw new InvalidConfigError('windowSize must be >= 1', 'windowSize');
    }
    if (this.config.minSharesForPplns < 1) {
      throw new InvalidConfigError('minSharesForPplns must be >= 1', 'minSharesForPplns');
    }
    if (this.config.windowSize < this.config.minSharesForPplns) {
      throw new InvalidConfigError(
        'windowSize must be >= minSharesForPplns',
        'windowSize'
      );
    }
  }

  /**
   * Calculate rewards using PPLNS algorithm.
   */
  async calculateRewards(
    blockReward: bigint,
    poolFeePercent: number,
    context: RewardContext
  ): Promise<RewardDistribution> {
    // 1. Get share window
    const shares = await this.getShareWindow(context.blockDaaScore);

    // 2. Check if we have enough shares for PPLNS
    if (shares.length < this.config.minSharesForPplns) {
      // Fallback to SOLO - give all to block finder
      return this.fallbackToSolo(blockReward, poolFeePercent, context.finderId);
    }

    // 3. Filter valid shares with positive difficulty
    const validShares = shares.filter(s => s.isValid && s.difficulty > 0);

    if (validShares.length === 0) {
      return this.fallbackToSolo(blockReward, poolFeePercent, context.finderId);
    }

    // 4. Aggregate shares by miner
    const minerStats = this.aggregateByMiner(validShares);

    // 5. Calculate pool fee
    const { feeAmount, distributable } = this.calculateFee(blockReward, poolFeePercent);

    // 6. Calculate total difficulty
    const totalDifficulty = [...minerStats.values()].reduce(
      (sum, s) => sum + s.totalDifficulty,
      0n
    );

    if (totalDifficulty === 0n) {
      return this.fallbackToSolo(blockReward, poolFeePercent, context.finderId);
    }

    // 7. Distribute rewards proportionally
    const rewards = new Map<string, bigint>();
    let totalDistributed = 0n;

    for (const [minerId, stats] of minerStats) {
      // reward = distributable * (minerDifficulty / totalDifficulty)
      // Use multiplication first to maintain precision
      const reward = (distributable * stats.totalDifficulty) / totalDifficulty;
      rewards.set(minerId, reward);
      totalDistributed += reward;
    }

    // 8. Handle dust (remainder from rounding)
    const dust = distributable - totalDistributed;
    const finalDust = this.handleDust(dust, rewards, minerStats);

    return {
      rewards,
      poolFeeAmount: feeAmount,
      totalDistributed: distributable - finalDust,
      dustAmount: finalDust,
      strategyName: this.name,
      metadata: {
        windowSize: this.config.windowSize,
        actualShareCount: validShares.length,
        uniqueMiners: minerStats.size,
        totalDifficulty: totalDifficulty.toString(),
      },
    };
  }

  /**
   * Get shares in the PPLNS window.
   */
  private async getShareWindow(maxDaaScore: bigint): Promise<Share[]> {
    return this.shareRepo.getLastNShares(this.config.windowSize, maxDaaScore);
  }

  /**
   * Aggregate shares by miner.
   */
  private aggregateByMiner(shares: Share[]): Map<string, MinerShareStats> {
    const stats = new Map<string, MinerShareStats>();
    let totalDifficulty = 0n;

    // First pass: calculate totals
    for (const share of shares) {
      // Convert difficulty to BigInt safely
      // If difficulty is a number, convert directly (integer part only)
      // If already BigInt, use as-is
      const difficulty = typeof share.difficulty === 'bigint'
        ? share.difficulty
        : BigInt(Math.trunc(share.difficulty));
      const existing = stats.get(share.minerId);

      if (existing) {
        existing.shareCount++;
        existing.totalDifficulty += difficulty;
      } else {
        stats.set(share.minerId, {
          minerId: share.minerId,
          shareCount: 1,
          totalDifficulty: difficulty,
          percentage: 0, // Will be calculated below
        });
      }

      totalDifficulty += difficulty;
    }

    // Second pass: calculate percentages
    if (totalDifficulty > 0n) {
      for (const [minerId, stat] of stats) {
        // percentage = (minerDiff * 10000) / totalDiff / 100 for 2 decimal places
        const percentage = Number((stat.totalDifficulty * 10000n) / totalDifficulty) / 100;
        stats.set(minerId, { ...stat, percentage });
      }
    }

    return stats;
  }

  /**
   * Calculate pool fee.
   */
  private calculateFee(
    blockReward: bigint,
    poolFeePercent: number
  ): { feeAmount: bigint; distributable: bigint } {
    const feeAmount = (blockReward * BigInt(Math.floor(poolFeePercent * 100))) / 10000n;
    const distributable = blockReward - feeAmount;
    return { feeAmount, distributable };
  }

  /**
   * Handle dust (remainder from integer division).
   * Adds dust to the top miner by difficulty.
   */
  private handleDust(
    dust: bigint,
    rewards: Map<string, bigint>,
    minerStats: Map<string, MinerShareStats>
  ): bigint {
    if (dust <= 0n || rewards.size === 0) {
      return dust;
    }

    // Find miner with highest difficulty
    // At this point rewards.size > 0 (checked above), so sortedMiners has at least one entry
    const sortedMiners = [...minerStats.entries()].sort((a, b) => {
      const aDiff = a[1].totalDifficulty;
      const bDiff = b[1].totalDifficulty;
      // Safe BigInt comparison without overflow
      return bDiff > aDiff ? 1 : bDiff < aDiff ? -1 : 0;
    });

    const topMiner = sortedMiners[0];
    const currentReward = rewards.get(topMiner[0]) ?? 0n;
    rewards.set(topMiner[0], currentReward + dust);
    return 0n; // No remaining dust
  }

  /**
   * Fallback to SOLO distribution when PPLNS is not applicable.
   */
  private fallbackToSolo(
    blockReward: bigint,
    poolFeePercent: number,
    finderId: string
  ): RewardDistribution {
    const { feeAmount, distributable } = this.calculateFee(blockReward, poolFeePercent);

    return {
      rewards: new Map([[finderId, distributable]]),
      poolFeeAmount: feeAmount,
      totalDistributed: distributable,
      dustAmount: 0n,
      strategyName: `${this.name}_solo_fallback`,
      metadata: {
        reason: 'insufficient_shares',
        minRequired: this.config.minSharesForPplns,
      },
    };
  }
}
