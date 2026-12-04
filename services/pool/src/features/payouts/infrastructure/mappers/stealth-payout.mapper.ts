/**
 * Stealth Payout Mapper
 *
 * Maps between domain StealthPayout entity and Prisma StealthPayout model.
 */

import type { StealthPayout as PrismaStealthPayout, Prisma } from '@prisma/client';
import { StealthPayout } from '../../domain/entities';
import { PayoutStatusVO } from '../../domain/value-objects';

export class StealthPayoutMapper {
  /**
   * Map Prisma record to domain entity
   */
  toDomain(record: PrismaStealthPayout): StealthPayout {
    return new StealthPayout({
      id: record.id,
      minerId: record.minerId,
      workerName: record.workerName,
      amount: record.amount,
      status: PayoutStatusVO.fromString(record.status),
      errorMessage: record.errorMessage,
      retryCount: record.retryCount,
      transactionId: record.transactionId,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      confirmedAt: record.confirmedAt,
      ephemeralPubkey: Buffer.from(record.ephemeralPubkey),
      viewTag: record.viewTag,
      destinationPubkey: Buffer.from(record.destinationPubkey),
      outputIndex: record.outputIndex,
      blockHash: record.blockHash,
      blockDaaScore: record.blockDaaScore,
    });
  }

  /**
   * Convert Buffer to Uint8Array for Prisma compatibility
   */
  private toUint8Array(buffer: Buffer): Uint8Array<ArrayBuffer> {
    const arrayBuffer = new ArrayBuffer(buffer.length);
    const uint8 = new Uint8Array(arrayBuffer);
    uint8.set(buffer);
    return uint8;
  }

  /**
   * Map domain entity to Prisma update input
   */
  toPersistence(entity: StealthPayout): Prisma.StealthPayoutUpdateInput {
    return {
      status: entity.getStatusString(),
      errorMessage: entity.getErrorMessage(),
      retryCount: entity.getRetryCount(),
      transactionId: entity.getTransactionId(),
      outputIndex: entity.getOutputIndex(),
      blockHash: entity.getBlockHash(),
      blockDaaScore: entity.getBlockDaaScore(),
      updatedAt: entity.getUpdatedAt(),
      confirmedAt: entity.getConfirmedAt(),
    };
  }

  /**
   * Map domain entity to Prisma create input
   */
  toCreateInput(entity: StealthPayout): Prisma.StealthPayoutCreateInput {
    return {
      minerId: entity.getMinerId(),
      workerName: entity.getWorkerName(),
      amount: entity.getAmount(),
      ephemeralPubkey: this.toUint8Array(entity.getEphemeralPubkey()),
      viewTag: entity.getViewTag(),
      destinationPubkey: this.toUint8Array(entity.getDestinationPubkey()),
      status: entity.getStatusString(),
      errorMessage: entity.getErrorMessage(),
      retryCount: entity.getRetryCount(),
      transactionId: entity.getTransactionId(),
      outputIndex: entity.getOutputIndex(),
      blockHash: entity.getBlockHash(),
      blockDaaScore: entity.getBlockDaaScore(),
    };
  }
}
