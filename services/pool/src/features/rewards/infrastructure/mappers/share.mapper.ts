/**
 * Share Mapper
 *
 * Maps between domain Share entity and Prisma Share model.
 */

import type { Share as PrismaShare, Prisma } from '@prisma/client';
import { Share } from '../../domain/entities';

export class ShareMapper {
  /**
   * Map Prisma record to domain entity
   */
  toDomain(record: PrismaShare): Share {
    return new Share({
      id: record.id,
      minerId: record.minerId,
      workerName: record.workerName,
      jobId: record.jobId,
      nonce: record.nonce,
      difficulty: record.difficulty,
      shareDiff: record.shareDiff,
      isValid: record.isValid,
      isBlock: record.isBlock,
      blockHash: record.blockHash,
      blockDaaScore: record.blockDaaScore,
      blockReward: record.blockReward,
      createdAt: record.createdAt,
    });
  }

  /**
   * Map domain entity to Prisma create input
   */
  toCreateInput(entity: Share): Prisma.ShareCreateInput {
    return {
      minerId: entity.minerId,
      workerName: entity.workerName,
      jobId: entity.jobId,
      nonce: entity.nonce,
      difficulty: entity.difficulty,
      shareDiff: entity.shareDiff,
      isValid: entity.isValid,
      isBlock: entity.isBlock,
      blockHash: entity.blockHash,
      blockDaaScore: entity.blockDaaScore,
      blockReward: entity.blockReward,
    };
  }

  /**
   * Map domain entity to Prisma createMany input
   */
  toCreateManyInput(entity: Share): Prisma.ShareCreateManyInput {
    return {
      minerId: entity.minerId,
      workerName: entity.workerName,
      jobId: entity.jobId,
      nonce: entity.nonce,
      difficulty: entity.difficulty,
      shareDiff: entity.shareDiff,
      isValid: entity.isValid,
      isBlock: entity.isBlock,
      blockHash: entity.blockHash,
      blockDaaScore: entity.blockDaaScore,
      blockReward: entity.blockReward,
    };
  }
}
