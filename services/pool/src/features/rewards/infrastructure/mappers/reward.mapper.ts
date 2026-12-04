/**
 * Reward Mapper
 *
 * Maps between domain entities and Prisma models for rewards.
 */

import {
  Prisma,
  type RewardDistribution as PrismaRewardDistribution,
  type MinerReward as PrismaMinerReward,
} from '@prisma/client';
import { RewardDistribution, MinerReward } from '../../domain/entities';

type PrismaDistributionWithRewards = PrismaRewardDistribution & {
  minerRewards?: PrismaMinerReward[];
};

export class RewardMapper {
  /**
   * Map Prisma RewardDistribution to domain entity
   */
  distributionToDomain(
    record: PrismaDistributionWithRewards
  ): RewardDistribution {
    const minerRewards = record.minerRewards?.map((r) =>
      this.minerRewardToDomain(r)
    );

    return new RewardDistribution({
      id: record.id,
      blockHash: record.blockHash,
      blockId: record.blockId,
      strategyName: record.strategyName,
      blockReward: record.blockReward,
      poolFeeAmount: record.poolFeeAmount,
      totalDistributed: record.totalDistributed,
      dustAmount: record.dustAmount,
      minerCount: record.minerCount,
      shareCount: record.shareCount,
      windowDifficulty: record.windowDifficulty,
      calculationTimeMs: record.calculationTimeMs,
      metadata: record.metadata as Record<string, unknown> | null,
      createdAt: record.createdAt,
      minerRewards,
    });
  }

  /**
   * Map Prisma MinerReward to domain entity
   */
  minerRewardToDomain(record: PrismaMinerReward): MinerReward {
    return new MinerReward({
      id: record.id,
      distributionId: record.distributionId,
      minerId: record.minerId,
      amount: record.amount,
      shareCount: record.shareCount,
      shareDifficulty: record.shareDifficulty,
      sharePercentage: record.sharePercentage,
      createdAt: record.createdAt,
    });
  }

  /**
   * Map domain RewardDistribution to Prisma create input
   */
  distributionToCreateInput(
    entity: RewardDistribution
  ): Prisma.RewardDistributionCreateInput {
    return {
      blockHash: entity.blockHash,
      block: entity.blockId
        ? { connect: { id: entity.blockId } }
        : undefined,
      strategyName: entity.strategyName,
      blockReward: entity.blockReward,
      poolFeeAmount: entity.poolFeeAmount,
      totalDistributed: entity.totalDistributed,
      dustAmount: entity.dustAmount,
      minerCount: entity.minerCount,
      shareCount: entity.shareCount,
      windowDifficulty: entity.windowDifficulty,
      calculationTimeMs: entity.calculationTimeMs,
      metadata: entity.metadata
        ? (entity.metadata as Prisma.InputJsonValue)
        : Prisma.JsonNull,
    };
  }

  /**
   * Map domain MinerReward to Prisma create input
   */
  minerRewardToCreateInput(
    entity: MinerReward,
    distributionId: bigint
  ): Prisma.MinerRewardCreateManyInput {
    return {
      distributionId,
      minerId: entity.minerId,
      amount: entity.amount,
      shareCount: entity.shareCount,
      shareDifficulty: entity.shareDifficulty,
      sharePercentage: entity.sharePercentage,
    };
  }
}
