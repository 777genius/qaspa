/**
 * Miners API Service
 *
 * Application service for miners API endpoints.
 */

import type { PrismaClient, Miner as PrismaMiner, Block } from '@prisma/client';

export interface MinerApiResponse {
  id: string;
  workerName: string;
  balance: string;
  totalPaid: string;
  totalEarned: string;
  isStealth: boolean;
  payoutAddress: string | null;
  firstSeenAt: string;
  lastShareAt: string | null;
  isOnline: boolean;
}

export interface MinerDetailApiResponse extends MinerApiResponse {
  shares24h: number;
  blocksFound: number;
  lastBlocks: Array<{
    hash: string;
    daaScore: string;
    reward: string;
    foundAt: string;
  }>;
}

export interface MinersListOptions {
  page: number;
  limit: number;
  filter?: 'online' | 'offline' | 'stealth' | 'regular';
  sortBy?: 'balance' | 'totalPaid' | 'totalEarned' | 'lastShareAt' | 'firstSeenAt';
  sortOrder?: 'asc' | 'desc';
}

export interface MinersListResult {
  miners: MinerApiResponse[];
  total: number;
  page: number;
  limit: number;
}

export class MinersApiService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly getConnectedAddresses?: () => Set<string>
  ) {}

  async listMiners(options: MinersListOptions): Promise<MinersListResult> {
    const {
      page,
      limit,
      filter,
      sortBy = 'balance',
      sortOrder = 'desc',
    } = options;
    const offset = (page - 1) * limit;

    // Build where clause
    const where = this.buildWhereClause(filter);

    // Build orderBy
    const orderBy = this.buildOrderBy(sortBy, sortOrder);

    // Execute queries in parallel
    const [total, miners] = await Promise.all([
      this.prisma.miner.count({ where }),
      this.prisma.miner.findMany({
        where,
        orderBy,
        take: limit,
        skip: offset,
      }),
    ]);

    const connectedAddresses = this.getConnectedAddresses?.() ?? new Set<string>();

    return {
      miners: miners.map((m) => this.mapToApiResponse(m, connectedAddresses)),
      total,
      page,
      limit,
    };
  }

  async getMinerById(
    minerId: string
  ): Promise<MinerDetailApiResponse | null> {
    const miner = await this.prisma.miner.findUnique({
      where: { minerId },
    });

    if (!miner) return null;

    // Get additional data in parallel
    const now = new Date();
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const [shares24h, blocks] = await Promise.all([
      this.prisma.share.count({
        where: {
          minerId,
          createdAt: { gte: oneDayAgo },
        },
      }),
      this.prisma.block.findMany({
        where: { minerId },
        orderBy: { foundAt: 'desc' },
        take: 10,
      }),
    ]);

    const connectedAddresses = this.getConnectedAddresses?.() ?? new Set<string>();

    return {
      ...this.mapToApiResponse(miner, connectedAddresses),
      shares24h,
      blocksFound: blocks.length,
      lastBlocks: blocks.map((b) => this.mapBlockToSummary(b)),
    };
  }

  private buildWhereClause(
    filter?: 'online' | 'offline' | 'stealth' | 'regular'
  ): Record<string, unknown> {
    const now = new Date();
    const tenMinutesAgo = new Date(now.getTime() - 10 * 60 * 1000);

    switch (filter) {
      case 'online':
        return { lastShareAt: { gt: tenMinutesAgo } };
      case 'offline':
        return {
          OR: [
            { lastShareAt: null },
            { lastShareAt: { lte: tenMinutesAgo } },
          ],
        };
      case 'stealth':
        return { isStealth: true };
      case 'regular':
        return { isStealth: false };
      default:
        return {};
    }
  }

  private buildOrderBy(
    sortBy: string,
    sortOrder: 'asc' | 'desc'
  ): Record<string, 'asc' | 'desc'> {
    const columnMap: Record<string, string> = {
      balance: 'balance',
      totalPaid: 'totalPaid',
      totalEarned: 'totalEarned',
      lastShareAt: 'lastShareAt',
      firstSeenAt: 'firstSeenAt',
    };

    const column = columnMap[sortBy] || 'balance';
    return { [column]: sortOrder };
  }

  private mapToApiResponse(
    miner: PrismaMiner,
    connectedAddresses: Set<string>
  ): MinerApiResponse {
    const address = miner.payoutAddress ?? miner.minerId;
    const isConnected = connectedAddresses.has(address);
    const hasRecentShare = miner.lastShareAt
      ? Date.now() - miner.lastShareAt.getTime() < 10 * 60 * 1000
      : false;

    return {
      id: miner.minerId,
      workerName: miner.workerName ?? miner.minerId.split('.')[0],
      balance: miner.balance.toString(),
      totalPaid: miner.totalPaid.toString(),
      totalEarned: miner.totalEarned.toString(),
      isStealth: miner.isStealth,
      payoutAddress: miner.payoutAddress,
      firstSeenAt: miner.firstSeenAt.toISOString(),
      lastShareAt: miner.lastShareAt?.toISOString() ?? null,
      isOnline: isConnected || hasRecentShare,
    };
  }

  private mapBlockToSummary(block: Block): {
    hash: string;
    daaScore: string;
    reward: string;
    foundAt: string;
  } {
    return {
      hash: block.blockHash,
      daaScore: block.daaScore.toString(),
      reward: block.rewardAmount.toString(),
      foundAt: block.foundAt.toISOString(),
    };
  }
}
