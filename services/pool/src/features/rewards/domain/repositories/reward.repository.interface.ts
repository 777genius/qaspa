/**
 * Reward Repository Interface
 *
 * Defines operations for reward distribution storage.
 */

import type { MinerReward, RewardDistribution } from '../entities';
import type { RewardDistribution as RewardDistributionInterface } from '../../strategies/reward-strategy.interface';

export interface IRewardRepository {
  /**
   * Save complete reward distribution (with miner rewards)
   * Uses transaction for atomicity
   *
   * Supports two signatures:
   * 1. New: saveDistribution(entity) - RewardDistribution entity
   * 2. Legacy: saveDistribution(blockHash, blockId, ...) - separate params
   */
  saveDistribution(distribution: RewardDistribution): Promise<bigint>;
  saveDistribution(
    blockHash: string,
    blockId: number | null,
    blockReward: bigint,
    distribution: RewardDistributionInterface,
    calculationTimeMs: number,
    shareCount?: number,
    windowDifficulty?: bigint
  ): Promise<bigint>;

  /**
   * Get distribution by block hash
   */
  getByBlockHash(blockHash: string): Promise<RewardDistribution | null>;

  /**
   * Get distribution by ID
   */
  getById(id: bigint): Promise<RewardDistribution | null>;

  /**
   * Get miner rewards for a distribution
   */
  getMinerRewards(distributionId: bigint): Promise<MinerReward[]>;

  /**
   * Get miner's reward history
   */
  getMinerRewardHistory(
    minerId: string,
    options?: { limit?: number; offset?: number }
  ): Promise<MinerReward[]>;

  /**
   * Get total rewards for a miner
   */
  getTotalByMiner(minerId: string): Promise<bigint>;

  /**
   * Check if block already has distribution
   */
  existsByBlockHash(blockHash: string): Promise<boolean>;
}
