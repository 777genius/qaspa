/**
 * Reward Service
 *
 * Orchestrates reward distribution using the configured strategy.
 * This is the main entry point for processing block rewards.
 */

import type { IEventEmitter } from '../../../core';
import type { RewardStrategyFactory } from '../strategies/strategy.factory';
import type { RewardContext, RewardDistribution } from '../strategies/reward-strategy.interface';
import type { ShareRepository } from '../strategies/pplns.strategy';
import type { IRewardRepository } from '../domain/repositories';
import { RewardDistributedEvent } from '../domain/events/reward-distributed.event';
import { poolMetrics } from '../../../monitoring/metrics';
import { getErrorMessage } from '../../../utils/errors';
import logger from '../../../utils/logger';

// =============================================================================
// TYPES
// =============================================================================

export interface RewardServiceConfig {
  /** Current reward strategy */
  strategy: string;
  /** Pool fee percentage (0-100) */
  poolFeePercent: number;
  /** PPLNS window size */
  pplnsWindowSize: number;
  /** Minimum shares for PPLNS */
  minSharesForPplns: number;
}

export interface BlockRewardEvent {
  /** Block database ID */
  blockId: number;
  /** Block hash */
  blockHash: string;
  /** Block DAA score */
  blockDaaScore: bigint;
  /** Miner who found the block */
  minerId: string;
  /** Total block reward (in sompi) */
  reward: bigint;
}

export interface RewardProcessingResult {
  /** Whether processing was successful */
  success: boolean;
  /** Distribution ID in database */
  distributionId?: bigint;
  /** Strategy used */
  strategyName?: string;
  /** Number of miners rewarded */
  minerCount?: number;
  /** Total distributed (in sompi) */
  totalDistributed?: bigint;
  /** Pool fee collected (in sompi) */
  poolFee?: bigint;
  /** Processing time in ms */
  processingTimeMs?: number;
  /** Error message if failed */
  error?: string;
}

// =============================================================================
// REWARD SERVICE
// =============================================================================

export class RewardService {
  constructor(
    private readonly strategyFactory: RewardStrategyFactory,
    private readonly shareRepo: ShareRepository,
    private readonly rewardRepo: IRewardRepository,
    private readonly eventEmitter: IEventEmitter,
    private readonly config: RewardServiceConfig
  ) {}

  /**
   * Process rewards for a confirmed block
   */
  async processBlockReward(event: BlockRewardEvent): Promise<RewardProcessingResult> {
    const startTime = Date.now();

    try {
      logger.info(
        `Processing rewards for block ${event.blockHash} (reward: ${event.reward.toString()}, finder: ${event.minerId})`
      );

      // 1. Get current strategy
      const strategy = this.strategyFactory.getCurrentStrategy();

      // 2. Build reward context
      const context = await this.buildRewardContext(event);

      // 3. Calculate rewards
      const distribution = await strategy.calculateRewards(
        event.reward,
        this.config.poolFeePercent,
        context
      );

      // 4. Save distribution to database
      const shareCount = context.shares.shares.length;
      const windowDifficulty = context.shares.totalDifficulty;
      const calculationTimeMs = Date.now() - startTime;

      const distributionId = await this.rewardRepo.saveDistribution(
        event.blockHash,
        event.blockId,
        event.reward,
        distribution,
        calculationTimeMs,
        shareCount,
        windowDifficulty
      );

      // 5. Update metrics
      this.updateMetrics(distribution, calculationTimeMs);

      // 6. Emit domain event
      await this.eventEmitter.emit(
        new RewardDistributedEvent(
          event.blockHash,
          event.blockDaaScore,
          strategy.name,
          distribution,
          calculationTimeMs
        )
      );

      const processingTimeMs = Date.now() - startTime;

      logger.info(
        `Rewards distributed (block: ${event.blockHash}, strategy: ${strategy.name}, ` +
        `miners: ${String(distribution.rewards.size)}, total: ${distribution.totalDistributed.toString()}, ` +
        `fee: ${distribution.poolFeeAmount.toString()}, time: ${String(processingTimeMs)}ms)`
      );

      return {
        success: true,
        distributionId,
        strategyName: strategy.name,
        minerCount: distribution.rewards.size,
        totalDistributed: distribution.totalDistributed,
        poolFee: distribution.poolFeeAmount,
        processingTimeMs,
      };
    } catch (error) {
      const errorMsg = getErrorMessage(error);
      logger.error(`Failed to process block reward: ${errorMsg}`);

      poolMetrics.rewardDistributionErrors.labels({ error_type: 'processing' }).inc();

      return {
        success: false,
        error: errorMsg,
      };
    }
  }

  /**
   * Build reward context for strategy
   */
  private async buildRewardContext(event: BlockRewardEvent): Promise<RewardContext> {
    // Get aggregated share stats for PPLNS
    const minerStats = await this.shareRepo.getShareWindowAggregated(
      event.blockDaaScore,
      this.config.pplnsWindowSize
    );

    // Calculate total difficulty
    let totalDifficulty = 0n;
    for (const stats of minerStats.values()) {
      totalDifficulty += stats.totalDifficulty;
    }

    // Convert to MinerShareStats format
    const minerShareStats = new Map<string, {
      minerId: string;
      shareCount: number;
      totalDifficulty: bigint;
      percentage: number;
    }>();

    for (const [minerId, stats] of minerStats) {
      const percentage = totalDifficulty > 0n
        ? Number((stats.totalDifficulty * 10000n) / totalDifficulty) / 100
        : 0;

      minerShareStats.set(minerId, {
        minerId,
        shareCount: stats.shareCount,
        totalDifficulty: stats.totalDifficulty,
        percentage,
      });
    }

    // Get actual shares for context (limited for memory)
    const shares = await this.shareRepo.getLastNShares(
      Math.min(this.config.pplnsWindowSize, 1000),
      event.blockDaaScore
    );

    // Calculate window dates from shares
    const now = new Date();
    const windowStart = shares.length > 0
      ? shares[shares.length - 1].createdAt
      : now;
    const windowEnd = shares.length > 0
      ? shares[0].createdAt
      : now;

    return {
      blockHash: event.blockHash,
      blockDaaScore: event.blockDaaScore,
      finderId: event.minerId,
      shares: {
        shares,
        totalDifficulty,
        minerShares: minerShareStats,
        uniqueMiners: minerShareStats.size,
        windowStart,
        windowEnd,
      },
    };
  }

  /**
   * Update Prometheus metrics
   */
  private updateMetrics(distribution: RewardDistribution, timeMs: number): void {
    poolMetrics.rewardDistributionsTotal
      .labels(distribution.strategyName)
      .inc();

    poolMetrics.rewardDistributionTime
      .labels(distribution.strategyName)
      .observe(timeMs / 1000);

    poolMetrics.totalRewardsDistributed.inc(Number(distribution.totalDistributed));
    poolMetrics.poolFeeCollected.inc(Number(distribution.poolFeeAmount));
    poolMetrics.minersRewardedHistogram.observe(distribution.rewards.size);
    poolMetrics.shareWindowSize.set(Number(distribution.metadata?.shareCount ?? 0));
  }

  /**
   * Get current strategy name
   */
  getCurrentStrategy(): string {
    return this.strategyFactory.getCurrentStrategy().name;
  }

  /**
   * Get available strategies
   */
  getAvailableStrategies(): string[] {
    return this.strategyFactory.getAvailableStrategies();
  }
}

// =============================================================================
// FACTORY
// =============================================================================

/**
 * Create reward service
 */
export function createRewardService(
  strategyFactory: RewardStrategyFactory,
  shareRepo: ShareRepository,
  rewardRepo: IRewardRepository,
  eventEmitter: IEventEmitter,
  config: RewardServiceConfig
): RewardService {
  return new RewardService(
    strategyFactory,
    shareRepo,
    rewardRepo,
    eventEmitter,
    config
  );
}
