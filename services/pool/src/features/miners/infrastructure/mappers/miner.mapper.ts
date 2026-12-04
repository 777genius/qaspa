/**
 * Miner Mapper
 *
 * Maps between domain Miner entity and Prisma Miner model.
 * Note: Does not implement generic IMapper due to Prisma-specific input types.
 */

import type { Miner as PrismaMiner, Prisma } from '@prisma/client';
import { Miner, StealthAddressVO } from '../../domain';

export class MinerMapper {
  /**
   * Map Prisma record to domain entity
   */
  toDomain(record: PrismaMiner): Miner {
    // Build stealth address from Uint8Array if present
    let stealthAddress: StealthAddressVO | null = null;
    if (record.stealthScanPubkey && record.stealthSpendPubkey) {
      stealthAddress = StealthAddressVO.fromBuffers(
        Buffer.from(record.stealthScanPubkey),
        Buffer.from(record.stealthSpendPubkey)
      );
    }

    return new Miner({
      id: record.id,
      minerId: record.minerId,
      workerName: record.workerName,
      balance: record.balance,
      totalPaid: record.totalPaid,
      totalEarned: record.totalEarned,
      isStealth: record.isStealth,
      stealthAddress,
      payoutAddress: record.payoutAddress,
      firstSeenAt: record.firstSeenAt,
      lastShareAt: record.lastShareAt,
      lastRewardAt: record.lastRewardAt,
    });
  }

  /**
   * Convert Buffer to Uint8Array for Prisma compatibility
   * Creates a new ArrayBuffer to ensure type compatibility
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
  toPersistence(entity: Miner): Prisma.MinerUpdateInput {
    const stealthAddress = entity.getStealthAddress();

    return {
      workerName: entity.getWorkerName(),
      balance: entity.getBalance(),
      totalPaid: entity.getTotalPaid(),
      totalEarned: entity.getTotalEarned(),
      isStealth: entity.getIsStealth(),
      stealthScanPubkey: stealthAddress
        ? this.toUint8Array(stealthAddress.getScanPubkey())
        : null,
      stealthSpendPubkey: stealthAddress
        ? this.toUint8Array(stealthAddress.getSpendPubkey())
        : null,
      payoutAddress: entity.getPayoutAddress(),
      lastShareAt: entity.getLastShareAt(),
      lastRewardAt: entity.getLastRewardAt(),
    };
  }

  /**
   * Map domain entity to Prisma create input
   */
  toCreateInput(entity: Miner): Prisma.MinerCreateInput {
    const stealthAddress = entity.getStealthAddress();

    return {
      minerId: entity.getMinerId(),
      workerName: entity.getWorkerName(),
      balance: entity.getBalance(),
      totalPaid: entity.getTotalPaid(),
      totalEarned: entity.getTotalEarned(),
      isStealth: entity.getIsStealth(),
      stealthScanPubkey: stealthAddress
        ? this.toUint8Array(stealthAddress.getScanPubkey())
        : null,
      stealthSpendPubkey: stealthAddress
        ? this.toUint8Array(stealthAddress.getSpendPubkey())
        : null,
      payoutAddress: entity.getPayoutAddress(),
      firstSeenAt: entity.getFirstSeenAt(),
      lastShareAt: entity.getLastShareAt(),
      lastRewardAt: entity.getLastRewardAt(),
    };
  }

  /**
   * Map domain entity to upsert input
   */
  toUpsertInput(entity: Miner): {
    where: Prisma.MinerWhereUniqueInput;
    create: Prisma.MinerCreateInput;
    update: Prisma.MinerUpdateInput;
  } {
    return {
      where: { minerId: entity.getMinerId() },
      create: this.toCreateInput(entity),
      update: this.toPersistence(entity),
    };
  }
}
