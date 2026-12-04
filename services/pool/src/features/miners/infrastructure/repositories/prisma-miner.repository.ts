/**
 * Prisma Miner Repository
 *
 * Implements IMinerRepository using Prisma ORM.
 */

import type { Prisma, Miner as PrismaMiner } from '@prisma/client';
import { PrismaBaseRepository } from '../../../../core/infrastructure';
import type { IMinerRepository } from '../../domain/repositories';
import { Miner } from '../../domain/entities';
import { MinerMapper } from '../mappers/miner.mapper';

type MinerWhereInput = Prisma.MinerWhereInput;

export class PrismaMinerRepository
  extends PrismaBaseRepository<Miner, MinerWhereInput>
  implements IMinerRepository
{
  private readonly mapper = new MinerMapper();

  protected get model(): typeof this.prisma.miner {
    return this.prisma.miner;
  }

  protected toDomain(record: PrismaMiner): Miner {
    return this.mapper.toDomain(record);
  }

  // ==========================================================================
  // IMinerReader Implementation
  // ==========================================================================

  /**
   * Find miner by miner ID (address)
   */
  async findByMinerId(minerId: string): Promise<Miner | null> {
    const record = await this.model.findUnique({
      where: { minerId },
    });
    return record ? this.toDomain(record) : null;
  }

  /**
   * Find miners with balance above threshold
   */
  async findWithMinimumBalance(threshold: bigint): Promise<Miner[]> {
    const records = await this.model.findMany({
      where: { balance: { gte: threshold } },
      orderBy: { balance: 'desc' },
    });
    return records.map((r) => this.toDomain(r));
  }

  /**
   * Find active miners (had shares recently)
   */
  async findActiveMiners(thresholdMinutes: number = 30): Promise<Miner[]> {
    const threshold = new Date(Date.now() - thresholdMinutes * 60 * 1000);

    const records = await this.model.findMany({
      where: { lastShareAt: { gte: threshold } },
      orderBy: { lastShareAt: 'desc' },
    });
    return records.map((r) => this.toDomain(r));
  }

  /**
   * Find stealth miners
   */
  async findStealthMiners(): Promise<Miner[]> {
    const records = await this.model.findMany({
      where: { isStealth: true },
      orderBy: { minerId: 'asc' },
    });
    return records.map((r) => this.toDomain(r));
  }

  /**
   * Count active miners
   */
  async countActive(thresholdMinutes: number = 30): Promise<number> {
    const threshold = new Date(Date.now() - thresholdMinutes * 60 * 1000);

    return this.model.count({
      where: { lastShareAt: { gte: threshold } },
    });
  }

  // ==========================================================================
  // IMinerWriter Implementation
  // ==========================================================================

  /**
   * Create new miner
   */
  async insert(miner: Miner): Promise<Miner> {
    const data = this.mapper.toCreateInput(miner);
    const record = await this.model.create({ data });
    return this.toDomain(record);
  }

  /**
   * Update existing miner
   */
  async save(miner: Miner): Promise<void> {
    const data = this.mapper.toPersistence(miner);
    await this.model.update({
      where: { id: miner.id },
      data,
    });
  }

  /**
   * Upsert miner (create if not exists, update if exists)
   */
  async upsert(miner: Miner): Promise<Miner> {
    const { where, create, update } = this.mapper.toUpsertInput(miner);
    const record = await this.model.upsert({ where, create, update });
    return this.toDomain(record);
  }

  /**
   * Add reward to miner balance (atomic operation)
   */
  async addReward(minerId: string, amount: bigint): Promise<bigint> {
    const record = await this.model.update({
      where: { minerId },
      data: {
        balance: { increment: amount },
        totalEarned: { increment: amount },
        lastRewardAt: new Date(),
      },
      select: { balance: true },
    });
    return record.balance;
  }

  /**
   * Deduct payout from miner balance (atomic operation)
   * Uses raw SQL for conditional update to prevent negative balance
   */
  async deductPayout(minerId: string, amount: bigint): Promise<boolean> {
    const result = await this.prisma.$executeRaw`
      UPDATE miners_balance
      SET balance = balance - ${amount},
          total_paid = total_paid + ${amount}
      WHERE miner_id = ${minerId}
        AND balance >= ${amount}
    `;
    return result > 0;
  }

  // ==========================================================================
  // Additional Query Methods
  // ==========================================================================

  /**
   * Get top miners by balance
   */
  async getTopByBalance(limit: number = 10): Promise<Miner[]> {
    const records = await this.model.findMany({
      where: { balance: { gt: 0n } },
      orderBy: { balance: 'desc' },
      take: limit,
    });
    return records.map((r) => this.toDomain(r));
  }

  /**
   * Get miners awaiting payout
   */
  async findAwaitingPayout(threshold: bigint): Promise<Miner[]> {
    const records = await this.model.findMany({
      where: {
        balance: { gte: threshold },
      },
      orderBy: { balance: 'desc' },
    });
    return records.map((r) => this.toDomain(r));
  }

  /**
   * Get miner statistics
   */
  async getStats(): Promise<{
    total: number;
    active: number;
    stealth: number;
    totalBalance: bigint;
  }> {
    const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000);

    const [total, active, stealth, balanceResult] = await Promise.all([
      this.model.count(),
      this.model.count({ where: { lastShareAt: { gte: thirtyMinutesAgo } } }),
      this.model.count({ where: { isStealth: true } }),
      this.model.aggregate({ _sum: { balance: true } }),
    ]);

    return {
      total,
      active,
      stealth,
      totalBalance: balanceResult._sum.balance ?? 0n,
    };
  }

  /**
   * Update last share timestamp
   */
  async recordShare(
    minerId: string,
    workerName?: string
  ): Promise<void> {
    await this.model.update({
      where: { minerId },
      data: {
        lastShareAt: new Date(),
        ...(workerName && { workerName }),
      },
    });
  }
}
