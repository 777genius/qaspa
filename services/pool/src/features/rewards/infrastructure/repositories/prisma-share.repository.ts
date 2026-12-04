/**
 * Prisma Share Repository
 *
 * Implements IShareRepository using Prisma ORM.
 * Uses raw SQL for PPLNS window query (stored procedure).
 */

import type { Prisma, Share as PrismaShare } from '@prisma/client';
import { PrismaBaseRepository } from '../../../../core/infrastructure';
import type {
  IShareRepository,
  MinerShareStats,
} from '../../domain/repositories';
import { Share } from '../../domain/entities';
import { ShareMapper } from '../mappers/share.mapper';

type ShareWhereInput = Prisma.ShareWhereInput;

export class PrismaShareRepository
  extends PrismaBaseRepository<Share, ShareWhereInput>
  implements IShareRepository
{
  private readonly mapper = new ShareMapper();

  protected get model(): typeof this.prisma.share {
    return this.prisma.share;
  }

  protected toDomain(record: PrismaShare): Share {
    return this.mapper.toDomain(record);
  }

  // ==========================================================================
  // Write Operations
  // ==========================================================================

  /**
   * Insert a single share
   */
  async insert(share: Share): Promise<Share> {
    const record = await this.model.create({
      data: this.mapper.toCreateInput(share),
    });
    return this.toDomain(record);
  }

  /**
   * Insert multiple shares in batch
   */
  async insertBatch(shares: Share[]): Promise<void> {
    if (shares.length === 0) return;

    await this.model.createMany({
      data: shares.map((s) => this.mapper.toCreateManyInput(s)),
    });
  }

  // ==========================================================================
  // Read Operations
  // ==========================================================================

  /**
   * Get PPLNS window using stored procedure
   * This remains as raw SQL due to complexity
   */
  async getPplnsWindow(
    blockDaaScore: bigint,
    windowSize: number
  ): Promise<Map<string, MinerShareStats>> {
    const result = await this.prisma.$queryRaw<
      Array<{
        miner_id: string;
        share_count: string;
        total_difficulty: string | number;
      }>
    >`
      SELECT * FROM get_pplns_share_window(${blockDaaScore}::bigint, ${windowSize}::integer)
    `;

    const stats = new Map<string, MinerShareStats>();

    for (const row of result) {
      // Handle scientific notation safely
      const difficultyValue = Number(row.total_difficulty);
      const difficultyInt = Number.isFinite(difficultyValue)
        ? Math.floor(difficultyValue)
        : 0;

      stats.set(row.miner_id, {
        shareCount: parseInt(row.share_count, 10),
        totalDifficulty: BigInt(difficultyInt),
      });
    }

    return stats;
  }

  /**
   * Get last N valid shares before given DAA score
   */
  async getLastNShares(windowSize: number, maxDaaScore: bigint): Promise<Share[]> {
    const records = await this.model.findMany({
      where: {
        isValid: true,
        difficulty: { gt: 0 },
        OR: [
          { blockDaaScore: null },
          { blockDaaScore: { lte: maxDaaScore } },
        ],
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: windowSize,
    });

    return records.map((r) => this.toDomain(r));
  }

  /**
   * Get shares in DAA score range
   */
  async getSharesInRange(
    minDaaScore: bigint,
    maxDaaScore: bigint
  ): Promise<Share[]> {
    const records = await this.model.findMany({
      where: {
        isValid: true,
        difficulty: { gt: 0 },
        blockDaaScore: {
          gte: minDaaScore,
          lte: maxDaaScore,
        },
      },
      orderBy: { blockDaaScore: 'desc' },
    });

    return records.map((r) => this.toDomain(r));
  }

  /**
   * Count total valid shares
   */
  async countValidShares(): Promise<number> {
    return this.model.count({
      where: {
        isValid: true,
        difficulty: { gt: 0 },
      },
    });
  }

  /**
   * Count shares in a window
   */
  async countInWindow(
    blockDaaScore: bigint,
    windowSize: number
  ): Promise<number> {
    const minDaaScore = blockDaaScore - BigInt(windowSize);

    return this.model.count({
      where: {
        isValid: true,
        difficulty: { gt: 0 },
        blockDaaScore: {
          gte: minDaaScore,
          lte: blockDaaScore,
        },
      },
    });
  }

  /**
   * Delete old shares (retention cleanup)
   */
  async deleteOlderThan(daaScore: bigint): Promise<number> {
    const result = await this.model.deleteMany({
      where: {
        blockDaaScore: { lt: daaScore },
      },
    });
    return result.count;
  }

  /**
   * Alias for getPplnsWindow (legacy compatibility)
   * @deprecated Use getPplnsWindow instead
   */
  async getShareWindowAggregated(
    maxDaaScore: bigint,
    windowSize: number
  ): Promise<Map<string, MinerShareStats>> {
    return this.getPplnsWindow(maxDaaScore, windowSize);
  }
}
