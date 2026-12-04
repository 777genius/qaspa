/**
 * Prisma Block Repository
 *
 * Implements IBlockRepository using Prisma ORM.
 */

import type { Prisma, Block as PrismaBlock } from '@prisma/client';
import { PrismaBaseRepository } from '../../../../core/infrastructure';
import type { IBlockRepository } from '../../domain/repositories/block.repository.interface';
import { Block } from '../../domain/entities/block.entity';
import { BlockMapper } from '../mappers/block.mapper';

type BlockWhereInput = Prisma.BlockWhereInput;

export class PrismaBlockRepository
  extends PrismaBaseRepository<Block, BlockWhereInput>
  implements IBlockRepository
{
  private readonly mapper = new BlockMapper();

  protected get model(): typeof this.prisma.block {
    return this.prisma.block;
  }

  protected toDomain(record: PrismaBlock): Block {
    return this.mapper.toDomain(record);
  }

  /**
   * Find block by hash
   */
  async findByHash(hash: string): Promise<Block | null> {
    const record = await this.model.findUnique({
      where: { blockHash: hash },
    });
    return record ? this.toDomain(record) : null;
  }

  /**
   * Find all pending blocks
   */
  async findPendingBlocks(): Promise<Block[]> {
    const records = await this.model.findMany({
      where: { status: 'PENDING' },
      orderBy: { foundAt: 'asc' },
    });
    return records.map((r) => this.toDomain(r));
  }

  /**
   * Save block (update)
   * Uses optimistic locking for status transitions to CONFIRMED/ORPHANED/REJECTED
   * Returns true if update succeeded, false if block was already processed
   */
  async save(block: Block): Promise<boolean> {
    const newStatus = block.getStatusString();
    const isPendingToFinal =
      newStatus === 'CONFIRMED' ||
      newStatus === 'ORPHANED' ||
      newStatus === 'REJECTED';

    if (isPendingToFinal) {
      // Optimistic locking: only update if still PENDING
      const result = await this.prisma.$executeRaw`
        UPDATE blocks SET
          status = ${newStatus},
          confirmation_count = ${block.getConfirmationCount()},
          maturity_daa_score = ${block.getMaturityDaaScore()},
          confirmed_at = ${block.getConfirmedAt()},
          error_message = ${block.getErrorMessage()}
        WHERE id = ${block.id} AND status = 'PENDING'
      `;
      return result > 0;
    }

    // For non-final status updates, no locking needed
    await this.model.update({
      where: { id: block.id },
      data: this.mapper.toPersistence(block),
    });
    return true;
  }

  /**
   * Count pending blocks
   */
  async countPending(): Promise<number> {
    return this.model.count({
      where: { status: 'PENDING' },
    });
  }

  /**
   * Insert new block
   */
  async insert(block: Block): Promise<Block> {
    const data = this.mapper.toCreateInput(block);
    const record = await this.model.create({ data });
    return this.toDomain(record);
  }

  // ==========================================================================
  // Additional query methods
  // ==========================================================================

  /**
   * Find blocks by miner
   */
  async findByMiner(
    minerId: string,
    options?: { limit?: number; offset?: number }
  ): Promise<Block[]> {
    const records = await this.model.findMany({
      where: { minerId },
      orderBy: { foundAt: 'desc' },
      take: options?.limit,
      skip: options?.offset,
    });
    return records.map((r) => this.toDomain(r));
  }

  /**
   * Get block statistics
   */
  async getStats(): Promise<{
    total: number;
    pending: number;
    confirmed: number;
    orphaned: number;
  }> {
    const [total, pending, confirmed, orphaned] = await Promise.all([
      this.model.count(),
      this.model.count({ where: { status: 'PENDING' } }),
      this.model.count({ where: { status: 'CONFIRMED' } }),
      this.model.count({ where: { status: 'ORPHANED' } }),
    ]);
    return { total, pending, confirmed, orphaned };
  }

  /**
   * Find recently confirmed blocks
   */
  async findRecentConfirmed(limit: number = 10): Promise<Block[]> {
    const records = await this.model.findMany({
      where: { status: 'CONFIRMED' },
      orderBy: { confirmedAt: 'desc' },
      take: limit,
    });
    return records.map((r) => this.toDomain(r));
  }

  /**
   * Find blocks awaiting reward distribution
   */
  async findAwaitingRewardDistribution(): Promise<Block[]> {
    const records = await this.model.findMany({
      where: {
        status: 'CONFIRMED',
        rewardsDistributed: false,
      },
      orderBy: { confirmedAt: 'asc' },
    });
    return records.map((r) => this.toDomain(r));
  }

  /**
   * Mark block as reward distributed
   */
  async markRewardsDistributed(blockId: number): Promise<void> {
    await this.model.update({
      where: { id: blockId },
      data: {
        rewardsDistributed: true,
        rewardsDistributedAt: new Date(),
      },
    });
  }
}
