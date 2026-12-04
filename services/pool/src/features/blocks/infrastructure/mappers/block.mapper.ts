/**
 * Block Mapper
 *
 * Maps between Prisma Block model and Domain Block entity.
 */

import type { Block as PrismaBlock, Prisma } from '@prisma/client';
import { Block } from '../../domain/entities/block.entity';
import { BlockStatusVO } from '../../domain/value-objects/block-status.vo';
import type { IMapper } from '../../../../core/infrastructure';

export class BlockMapper implements IMapper<Block, PrismaBlock> {
  /**
   * Convert Prisma record to domain entity
   */
  toDomain(record: PrismaBlock): Block {
    return new Block({
      id: record.id,
      blockHash: record.blockHash,
      daaScore: record.daaScore,
      blueScore: record.blueScore,
      minerId: record.minerId,
      workerName: record.workerName,
      rewardAmount: record.rewardAmount,
      feeAmount: record.feeAmount,
      status: BlockStatusVO.fromString(record.status),
      confirmationCount: record.confirmationCount,
      maturityDaaScore: record.maturityDaaScore,
      foundAt: record.foundAt,
      confirmedAt: record.confirmedAt,
      errorMessage: record.errorMessage,
    });
  }

  /**
   * Convert domain entity to Prisma update input
   */
  toPersistence(entity: Block): Partial<PrismaBlock> {
    return {
      status: entity.getStatusString(),
      confirmationCount: entity.getConfirmationCount(),
      maturityDaaScore: entity.getMaturityDaaScore(),
      confirmedAt: entity.getConfirmedAt(),
      errorMessage: entity.getErrorMessage(),
    };
  }

  /**
   * Convert domain entity to Prisma create input
   */
  toCreateInput(entity: Block): Prisma.BlockCreateInput {
    return {
      blockHash: entity.getBlockHash(),
      daaScore: entity.getDaaScore(),
      blueScore: entity.getBlueScore(),
      minerId: entity.getMinerId(),
      workerName: entity.getWorkerName(),
      rewardAmount: entity.getRewardAmount(),
      feeAmount: entity.getFeeAmount(),
      status: entity.getStatusString(),
      confirmationCount: entity.getConfirmationCount(),
      maturityDaaScore: entity.getMaturityDaaScore(),
    };
  }
}
