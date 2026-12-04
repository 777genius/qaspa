/**
 * Blocks API Service
 *
 * Application service for blocks API endpoints.
 */

import type { PrismaClient, Block as PrismaBlock } from '@prisma/client';

export type BlockStatus = 'PENDING' | 'CONFIRMED' | 'ORPHANED' | 'REJECTED';

export interface BlockApiResponse {
  id: number;
  hash: string;
  daaScore: string;
  blueScore: string | null;
  minerId: string;
  workerName: string | null;
  reward: string;
  fees: string;
  status: BlockStatus;
  confirmations: number;
  foundAt: string;
  confirmedAt: string | null;
}

export interface BlocksListOptions {
  page: number;
  limit: number;
  status?: BlockStatus;
  minerId?: string;
}

export interface BlocksStats {
  total: number;
  pending: number;
  confirmed: number;
  orphaned: number;
}

export interface BlocksListResult {
  blocks: BlockApiResponse[];
  total: number;
  page: number;
  limit: number;
  stats: BlocksStats;
}

export class BlocksApiService {
  constructor(private readonly prisma: PrismaClient) {}

  async listBlocks(options: BlocksListOptions): Promise<BlocksListResult> {
    const { page, limit, status, minerId } = options;
    const offset = (page - 1) * limit;

    // Build where clause
    const where: { status?: string; minerId?: string } = {};
    if (status) where.status = status;
    if (minerId) where.minerId = minerId;

    // Execute queries in parallel
    const [total, statsResult, blocks] = await Promise.all([
      this.prisma.block.count({ where }),
      this.getStats(),
      this.prisma.block.findMany({
        where,
        orderBy: { foundAt: 'desc' },
        take: limit,
        skip: offset,
      }),
    ]);

    return {
      blocks: blocks.map((b) => this.mapToApiResponse(b)),
      total,
      page,
      limit,
      stats: statsResult,
    };
  }

  async getBlockByHash(hash: string): Promise<BlockApiResponse | null> {
    const block = await this.prisma.block.findUnique({
      where: { blockHash: hash },
    });

    return block ? this.mapToApiResponse(block) : null;
  }

  async getStats(): Promise<BlocksStats> {
    const result = await this.prisma.block.groupBy({
      by: ['status'],
      _count: { id: true },
    });

    const stats: BlocksStats = {
      total: 0,
      pending: 0,
      confirmed: 0,
      orphaned: 0,
    };

    for (const row of result) {
      const count = row._count.id;
      stats.total += count;

      switch (row.status) {
        case 'PENDING':
          stats.pending = count;
          break;
        case 'CONFIRMED':
          stats.confirmed = count;
          break;
        case 'ORPHANED':
          stats.orphaned = count;
          break;
      }
    }

    return stats;
  }

  private mapToApiResponse(block: PrismaBlock): BlockApiResponse {
    return {
      id: block.id,
      hash: block.blockHash,
      daaScore: block.daaScore.toString(),
      blueScore: block.blueScore?.toString() ?? null,
      minerId: block.minerId,
      workerName: block.workerName,
      reward: block.rewardAmount.toString(),
      fees: block.feeAmount.toString(),
      status: block.status as BlockStatus,
      confirmations: block.confirmationCount,
      foundAt: block.foundAt.toISOString(),
      confirmedAt: block.confirmedAt?.toISOString() ?? null,
    };
  }
}
