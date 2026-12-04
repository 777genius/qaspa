/**
 * Prisma Reward Repository
 *
 * Implements IRewardRepository using Prisma ORM.
 * Handles reward distributions and miner rewards.
 */

// Prisma types are used via the mapper
import { prisma } from '../../../../core/infrastructure';
import type { IRewardRepository } from '../../domain/repositories';
import { RewardDistribution, MinerReward } from '../../domain/entities';
import { RewardMapper } from '../mappers/reward.mapper';
import type { RewardDistribution as RewardDistributionInterface } from '../../strategies/reward-strategy.interface';

export class PrismaRewardRepository implements IRewardRepository {
  private readonly mapper = new RewardMapper();

  /**
   * Save complete reward distribution with miner rewards
   * Supports both new (entity) and legacy (multi-param) signatures.
   * Uses transaction for atomicity
   */
  async saveDistribution(
    distributionOrBlockHash: RewardDistribution | string,
    blockId?: number | null,
    blockReward?: bigint,
    distribution?: RewardDistributionInterface,
    calculationTimeMs?: number,
    shareCount?: number,
    windowDifficulty?: bigint
  ): Promise<bigint> {
    // Check if using legacy signature (first arg is string blockHash)
    if (typeof distributionOrBlockHash === 'string') {
      if (blockReward === undefined || distribution === undefined) {
        throw new Error('Legacy signature requires blockReward and distribution parameters');
      }
      const entity = RewardDistribution.create(
        distributionOrBlockHash, // blockHash
        blockId ?? null,
        blockReward,
        distribution.strategyName,
        distribution.rewards,
        distribution.poolFeeAmount,
        {
          shareCount,
          windowDifficulty,
          calculationTimeMs,
        }
      );
      return this.saveDistributionEntity(entity);
    }

    // New signature: first arg is RewardDistribution entity
    return this.saveDistributionEntity(distributionOrBlockHash);
  }

  /**
   * Internal: Save RewardDistribution entity
   */
  private async saveDistributionEntity(distribution: RewardDistribution): Promise<bigint> {
    return prisma.$transaction(async (tx) => {
      // Check if already exists (race condition protection)
      const existing = await tx.rewardDistribution.findUnique({
        where: { blockHash: distribution.blockHash },
        select: { id: true },
      });

      if (existing) {
        return existing.id;
      }

      // Create distribution
      const created = await tx.rewardDistribution.create({
        data: this.mapper.distributionToCreateInput(distribution),
      });

      // Create miner rewards
      const minerRewards = distribution.getMinerRewards();
      if (minerRewards.length > 0) {
        await tx.minerReward.createMany({
          data: minerRewards.map((r) =>
            this.mapper.minerRewardToCreateInput(r, created.id)
          ),
        });
      }

      // Update miner balances
      for (const reward of minerRewards) {
        if (reward.amount <= 0n) continue;

        await tx.$executeRaw`
          SELECT increment_miner_balance(${reward.minerId}::varchar, ${reward.amount}::bigint)
        `;
      }

      // Mark block as rewards distributed
      if (distribution.blockId) {
        await tx.block.update({
          where: { id: distribution.blockId },
          data: {
            rewardsDistributed: true,
            rewardsDistributedAt: new Date(),
          },
        });
      }

      return created.id;
    });
  }

  /**
   * Get distribution by block hash
   */
  async getByBlockHash(blockHash: string): Promise<RewardDistribution | null> {
    const record = await prisma.rewardDistribution.findUnique({
      where: { blockHash },
      include: { minerRewards: true },
    });

    return record ? this.mapper.distributionToDomain(record) : null;
  }

  /**
   * Get distribution by ID
   */
  async getById(id: bigint): Promise<RewardDistribution | null> {
    const record = await prisma.rewardDistribution.findUnique({
      where: { id },
      include: { minerRewards: true },
    });

    return record ? this.mapper.distributionToDomain(record) : null;
  }

  /**
   * Get miner rewards for a distribution
   */
  async getMinerRewards(distributionId: bigint): Promise<MinerReward[]> {
    const records = await prisma.minerReward.findMany({
      where: { distributionId },
      orderBy: { amount: 'desc' },
    });

    return records.map((r) => this.mapper.minerRewardToDomain(r));
  }

  /**
   * Get miner's reward history
   */
  async getMinerRewardHistory(
    minerId: string,
    options?: { limit?: number; offset?: number }
  ): Promise<MinerReward[]> {
    const records = await prisma.minerReward.findMany({
      where: { minerId },
      orderBy: { createdAt: 'desc' },
      take: options?.limit,
      skip: options?.offset,
    });

    return records.map((r) => this.mapper.minerRewardToDomain(r));
  }

  /**
   * Get total rewards for a miner
   */
  async getTotalByMiner(minerId: string): Promise<bigint> {
    const result = await prisma.minerReward.aggregate({
      where: { minerId },
      _sum: { amount: true },
    });

    return result._sum.amount ?? 0n;
  }

  /**
   * Check if block already has distribution
   */
  async existsByBlockHash(blockHash: string): Promise<boolean> {
    const count = await prisma.rewardDistribution.count({
      where: { blockHash },
    });
    return count > 0;
  }

  // ==========================================================================
  // Additional Query Methods
  // ==========================================================================

  /**
   * Get recent distributions
   */
  async getRecent(limit: number = 10): Promise<RewardDistribution[]> {
    const records = await prisma.rewardDistribution.findMany({
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: { minerRewards: true },
    });

    return records.map((r) => this.mapper.distributionToDomain(r));
  }

  /**
   * Get distributions by strategy
   */
  async getByStrategy(
    strategyName: string,
    options?: { limit?: number; offset?: number }
  ): Promise<RewardDistribution[]> {
    const records = await prisma.rewardDistribution.findMany({
      where: { strategyName },
      orderBy: { createdAt: 'desc' },
      take: options?.limit,
      skip: options?.offset,
      include: { minerRewards: true },
    });

    return records.map((r) => this.mapper.distributionToDomain(r));
  }

  /**
   * Get distribution stats
   */
  async getStats(): Promise<{
    totalDistributions: number;
    totalDistributed: bigint;
    totalPoolFees: bigint;
  }> {
    const result = await prisma.rewardDistribution.aggregate({
      _count: true,
      _sum: {
        totalDistributed: true,
        poolFeeAmount: true,
      },
    });

    return {
      totalDistributions: result._count,
      totalDistributed: result._sum.totalDistributed ?? 0n,
      totalPoolFees: result._sum.poolFeeAmount ?? 0n,
    };
  }
}
