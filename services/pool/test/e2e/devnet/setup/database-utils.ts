/**
 * Database Utilities for E2E Tests (Prisma)
 *
 * Provides direct database access for test setup and verification.
 * Uses Prisma ORM for all database operations.
 */

import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { DEVNET_CONFIG } from './devnet-config';

// =============================================================================
// TYPES
// =============================================================================

export interface ShareInput {
  minerId: string;
  workerName: string;
  jobId: string;
  nonce: string;
  difficulty: number;
  shareDiff: number;
  isValid: boolean;
  isBlock: boolean;
  blockHash?: string;
  blockDaaScore?: bigint;
  blockReward?: bigint;
}

export interface BlockInput {
  blockHash: string;
  daaScore: bigint;
  blueScore?: bigint;
  minerId: string;
  workerName: string;
  rewardAmount: bigint;
  feeAmount: bigint;
}

export interface MinerInput {
  minerId: string;
  workerName?: string;
  isStealth?: boolean;
  stealthScanPubkey?: Buffer;
  stealthSpendPubkey?: Buffer;
  payoutAddress?: string;
  balance?: bigint;
}

export interface StealthPayoutInput {
  minerId: string;
  workerName?: string;
  amount: bigint;
  ephemeralPubkey: Buffer;
  viewTag: number;
  destinationPubkey: Buffer;
  status?: 'PENDING' | 'BROADCASTING' | 'CONFIRMED' | 'FAILED';
}

export interface BlockRecord {
  id: number;
  block_hash: string;
  daa_score: string;
  blue_score: string | null;
  miner_id: string;
  worker_name: string | null;
  reward_amount: string;
  fee_amount: string;
  status: 'PENDING' | 'CONFIRMED' | 'ORPHANED' | 'REJECTED';
  confirmation_count: number;
  maturity_daa_score: string | null;
  found_at: Date;
  confirmed_at: Date | null;
}

export interface MinerRecord {
  id: number;
  miner_id: string;
  worker_name: string | null;
  balance: string;
  total_paid: string;
  total_earned: string;
  is_stealth: boolean;
  stealth_scan_pubkey: Buffer | null;
  stealth_spend_pubkey: Buffer | null;
  payout_address: string | null;
  first_seen_at: Date;
  last_share_at: Date | null;
}

export interface ShareRecord {
  id: string;
  miner_id: string;
  worker_name: string | null;
  job_id: string;
  nonce: string;
  difficulty: number;
  share_diff: number;
  is_valid: boolean;
  is_block: boolean;
  block_hash: string | null;
  block_daa_score: string | null;
  block_reward: string | null;
  created_at: Date;
}

export interface StealthPayoutRecord {
  id: number;
  miner_id: string;
  worker_name: string | null;
  amount: string;
  ephemeral_pubkey: Buffer;
  view_tag: number;
  destination_pubkey: Buffer;
  transaction_id: string | null;
  output_index: number | null;
  block_hash: string | null;
  block_daa_score: string | null;
  status: 'PENDING' | 'BROADCASTING' | 'CONFIRMED' | 'FAILED';
  error_message: string | null;
  retry_count: number;
  created_at: Date;
  confirmed_at: Date | null;
}

// =============================================================================
// E2E DATABASE CLASS (PRISMA)
// =============================================================================

export class E2EDatabase {
  private prisma: PrismaClient | null = null;

  /**
   * Connect to the database using Prisma
   */
  async connect(): Promise<void> {
    const connectionString = DEVNET_CONFIG.database.url;
    const adapter = new PrismaPg({ connectionString });

    this.prisma = new PrismaClient({
      adapter,
      log: ['error'],
    });

    // Test connection
    await this.prisma.$queryRaw`SELECT 1`;
  }

  /**
   * Close the database connection
   */
  async close(): Promise<void> {
    if (this.prisma) {
      await this.prisma.$disconnect();
      this.prisma = null;
    }
  }

  /**
   * Get the underlying Prisma client
   */
  getPrisma(): PrismaClient {
    if (!this.prisma) {
      throw new Error('Database not connected. Call connect() first.');
    }
    return this.prisma;
  }

  // ===========================================================================
  // CLEANUP
  // ===========================================================================

  /**
   * Clean up all test data
   */
  async cleanup(): Promise<void> {
    const p = this.getPrisma();
    await p.$transaction([
      p.stealthPayout.deleteMany(),
      p.regularPayout.deleteMany(),
      p.minerReward.deleteMany(),
      p.rewardDistribution.deleteMany(),
      p.share.deleteMany(),
      p.workerStats.deleteMany(),
      p.hashrateHistory.deleteMany(),
      p.poolStats.deleteMany(),
      p.block.deleteMany(),
      p.miner.deleteMany(),
    ]);
  }

  /**
   * Clean up specific tables
   */
  async cleanupTables(tables: string[]): Promise<void> {
    const p = this.getPrisma();
    const tableMap: Record<string, { deleteMany: () => Promise<unknown> }> = {
      shares: p.share,
      blocks: p.block,
      miners_balance: p.miner,
      stealth_payouts: p.stealthPayout,
      regular_payouts: p.regularPayout,
      pool_stats: p.poolStats,
      worker_stats: p.workerStats,
      reward_distributions: p.rewardDistribution,
      miner_rewards: p.minerReward,
      hashrate_history: p.hashrateHistory,
    };

    for (const table of tables) {
      const model = tableMap[table];
      if (model) {
        await model.deleteMany();
      }
    }
  }

  // ===========================================================================
  // MINERS
  // ===========================================================================

  /**
   * Insert a test miner
   */
  async insertMiner(input: MinerInput): Promise<MinerRecord> {
    const p = this.getPrisma();

    const result = await p.miner.upsert({
      where: { minerId: input.minerId },
      create: {
        minerId: input.minerId,
        workerName: input.workerName ?? 'default',
        balance: input.balance ?? BigInt(0),
        totalPaid: BigInt(0),
        totalEarned: BigInt(0),
        isStealth: input.isStealth ?? false,
        stealthScanPubkey: input.stealthScanPubkey ?? null,
        stealthSpendPubkey: input.stealthSpendPubkey ?? null,
        payoutAddress: input.isStealth ? null : input.payoutAddress ?? input.minerId,
      },
      update: {
        balance: input.balance ?? BigInt(0),
        workerName: input.workerName,
      },
    });

    return this.mapMiner(result);
  }

  /**
   * Get miner by ID
   */
  async getMiner(minerId: string): Promise<MinerRecord | null> {
    const p = this.getPrisma();
    const result = await p.miner.findUnique({ where: { minerId } });
    return result ? this.mapMiner(result) : null;
  }

  /**
   * Get miner balance
   */
  async getMinerBalance(minerId: string): Promise<bigint> {
    const miner = await this.getMiner(minerId);
    return miner ? BigInt(miner.balance) : BigInt(0);
  }

  /**
   * Update miner balance (upsert - creates miner if not exists)
   */
  async updateMinerBalance(minerId: string, amount: bigint): Promise<void> {
    const p = this.getPrisma();
    await p.miner.upsert({
      where: { minerId },
      create: {
        minerId,
        workerName: 'default',
        balance: amount,
        totalPaid: BigInt(0),
        totalEarned: amount,
        isStealth: false,
        payoutAddress: minerId, // Required for non-stealth miners (chk_address constraint)
      },
      update: {
        balance: { increment: amount },
        totalEarned: { increment: amount },
      },
    });
  }

  // ===========================================================================
  // SHARES
  // ===========================================================================

  /**
   * Insert a single share
   */
  async insertShare(share: ShareInput): Promise<ShareRecord> {
    const p = this.getPrisma();

    const result = await p.share.create({
      data: {
        minerId: share.minerId,
        workerName: share.workerName,
        jobId: share.jobId,
        nonce: share.nonce.substring(0, 32), // Ensure nonce fits varchar(32)
        difficulty: share.difficulty,
        shareDiff: share.shareDiff,
        isValid: share.isValid,
        isBlock: share.isBlock,
        blockHash: share.blockHash ?? null,
        blockDaaScore: share.blockDaaScore ?? null,
        blockReward: share.blockReward ?? null,
      },
    });

    return this.mapShare(result);
  }

  /**
   * Insert multiple shares (batch)
   */
  async insertShares(shares: ShareInput[]): Promise<void> {
    if (shares.length === 0) return;
    const p = this.getPrisma();

    await p.share.createMany({
      data: shares.map((share) => ({
        minerId: share.minerId,
        workerName: share.workerName,
        jobId: share.jobId,
        nonce: share.nonce.substring(0, 32),
        difficulty: share.difficulty,
        shareDiff: share.shareDiff,
        isValid: share.isValid,
        isBlock: share.isBlock,
        blockHash: share.blockHash ?? null,
        blockDaaScore: share.blockDaaScore ?? null,
        blockReward: share.blockReward ?? null,
      })),
    });
  }

  /**
   * Get shares for a miner
   */
  async getSharesForMiner(minerId: string, limit = 100): Promise<ShareRecord[]> {
    const p = this.getPrisma();
    const results = await p.share.findMany({
      where: { minerId },
      orderBy: { id: 'desc' },
      take: limit,
    });
    return results.map((r) => this.mapShare(r));
  }

  /**
   * Get shares in PPLNS window
   */
  async getSharesInWindow(windowSize: number, maxDaaScore?: bigint): Promise<ShareRecord[]> {
    const p = this.getPrisma();

    const results = await p.share.findMany({
      where: {
        isValid: true,
        ...(maxDaaScore !== undefined && {
          OR: [
            { blockDaaScore: null },
            { blockDaaScore: { lte: maxDaaScore } },
          ],
        }),
      },
      orderBy: { id: 'desc' },
      take: windowSize,
    });

    return results.map((r) => this.mapShare(r));
  }

  /**
   * Count shares for miner
   */
  async countSharesForMiner(minerId: string): Promise<number> {
    const p = this.getPrisma();
    return p.share.count({ where: { minerId } });
  }

  // ===========================================================================
  // BLOCKS
  // ===========================================================================

  /**
   * Insert a block
   */
  async insertBlock(block: BlockInput): Promise<BlockRecord> {
    const p = this.getPrisma();

    // Ensure miner exists
    await p.miner.upsert({
      where: { minerId: block.minerId },
      create: {
        minerId: block.minerId,
        workerName: block.workerName,
        balance: BigInt(0),
        totalPaid: BigInt(0),
        totalEarned: BigInt(0),
        isStealth: false,
        payoutAddress: block.minerId, // Required for non-stealth miners (chk_address constraint)
      },
      update: {},
    });

    const result = await p.block.create({
      data: {
        blockHash: block.blockHash,
        daaScore: block.daaScore,
        blueScore: block.blueScore ?? null,
        minerId: block.minerId,
        workerName: block.workerName,
        rewardAmount: block.rewardAmount,
        feeAmount: block.feeAmount,
        status: 'PENDING',
        confirmationCount: 0,
      },
    });

    return this.mapBlock(result);
  }

  /**
   * Get block by hash
   */
  async getBlock(blockHash: string): Promise<BlockRecord | null> {
    const p = this.getPrisma();
    const result = await p.block.findUnique({ where: { blockHash } });
    return result ? this.mapBlock(result) : null;
  }

  /**
   * Get blocks for miner
   */
  async getBlocksForMiner(minerId: string): Promise<BlockRecord[]> {
    const p = this.getPrisma();
    const results = await p.block.findMany({
      where: { minerId },
      orderBy: { foundAt: 'desc' },
    });
    return results.map((r) => this.mapBlock(r));
  }

  /**
   * Get pending blocks
   */
  async getPendingBlocks(): Promise<BlockRecord[]> {
    const p = this.getPrisma();
    const results = await p.block.findMany({
      where: { status: 'PENDING' },
      orderBy: { foundAt: 'asc' },
    });
    return results.map((r) => this.mapBlock(r));
  }

  /**
   * Update block status
   */
  async updateBlockStatus(
    blockHash: string,
    status: 'PENDING' | 'CONFIRMED' | 'ORPHANED' | 'REJECTED'
  ): Promise<void> {
    const p = this.getPrisma();
    await p.block.update({
      where: { blockHash },
      data: {
        status,
        confirmedAt: status === 'CONFIRMED' ? new Date() : null,
      },
    });
  }

  // ===========================================================================
  // PAYOUTS
  // ===========================================================================

  /**
   * Insert a stealth payout
   */
  async insertStealthPayout(input: StealthPayoutInput): Promise<StealthPayoutRecord> {
    const p = this.getPrisma();

    const result = await p.stealthPayout.create({
      data: {
        minerId: input.minerId,
        workerName: input.workerName ?? null,
        amount: input.amount,
        ephemeralPubkey: input.ephemeralPubkey,
        viewTag: input.viewTag,
        destinationPubkey: input.destinationPubkey,
        status: input.status ?? 'PENDING',
      },
    });

    return this.mapStealthPayout(result);
  }

  /**
   * Get stealth payouts for miner
   */
  async getStealthPayoutsForMiner(minerId: string): Promise<StealthPayoutRecord[]> {
    const p = this.getPrisma();
    const results = await p.stealthPayout.findMany({
      where: { minerId },
      orderBy: { createdAt: 'desc' },
    });
    return results.map((r) => this.mapStealthPayout(r));
  }

  /**
   * Get pending payouts
   */
  async getPendingPayouts(): Promise<StealthPayoutRecord[]> {
    const p = this.getPrisma();
    const results = await p.stealthPayout.findMany({
      where: { status: 'PENDING' },
      orderBy: { createdAt: 'asc' },
    });
    return results.map((r) => this.mapStealthPayout(r));
  }

  /**
   * Update payout status
   */
  async updatePayoutStatus(
    payoutId: number,
    status: 'PENDING' | 'BROADCASTING' | 'CONFIRMED' | 'FAILED',
    data?: { transactionId?: string; errorMessage?: string; retryCount?: number }
  ): Promise<void> {
    const p = this.getPrisma();
    await p.stealthPayout.update({
      where: { id: payoutId },
      data: {
        status,
        transactionId: data?.transactionId,
        errorMessage: data?.errorMessage,
        retryCount: data?.retryCount,
        confirmedAt: status === 'CONFIRMED' ? new Date() : undefined,
      },
    });
  }

  /**
   * Count payouts by status
   */
  async countPayoutsByStatus(
    status: 'PENDING' | 'BROADCASTING' | 'CONFIRMED' | 'FAILED'
  ): Promise<number> {
    const p = this.getPrisma();
    return p.stealthPayout.count({ where: { status } });
  }

  // ===========================================================================
  // REWARD DISTRIBUTIONS
  // ===========================================================================

  /**
   * Get reward distribution by block hash
   */
  async getRewardDistribution(blockHash: string): Promise<{
    id: bigint;
    blockHash: string;
    strategyName: string;
    blockReward: bigint;
    poolFeeAmount: bigint;
    totalDistributed: bigint;
    minerCount: number;
    metadata: unknown;
  } | null> {
    const p = this.getPrisma();
    const result = await p.rewardDistribution.findUnique({
      where: { blockHash },
    });
    return result;
  }

  /**
   * Get miner rewards for a distribution
   */
  async getMinerRewards(distributionId: bigint): Promise<{
    minerId: string;
    amount: bigint;
    shareCount: number | null;
  }[]> {
    const p = this.getPrisma();
    const results = await p.minerReward.findMany({
      where: { distributionId },
    });
    return results.map((r) => ({
      minerId: r.minerId,
      amount: r.amount,
      shareCount: r.shareCount,
    }));
  }

  // ===========================================================================
  // STATS
  // ===========================================================================

  /**
   * Get total shares count
   */
  async getTotalSharesCount(): Promise<number> {
    const p = this.getPrisma();
    return p.share.count();
  }

  /**
   * Get valid shares count
   */
  async getValidSharesCount(): Promise<number> {
    const p = this.getPrisma();
    return p.share.count({ where: { isValid: true } });
  }

  /**
   * Get total blocks count
   */
  async getTotalBlocksCount(): Promise<number> {
    const p = this.getPrisma();
    return p.block.count();
  }

  /**
   * Get confirmed blocks count
   */
  async getConfirmedBlocksCount(): Promise<number> {
    const p = this.getPrisma();
    return p.block.count({ where: { status: 'CONFIRMED' } });
  }

  /**
   * Get orphaned blocks count
   */
  async getOrphanedBlocksCount(): Promise<number> {
    const p = this.getPrisma();
    return p.block.count({ where: { status: 'ORPHANED' } });
  }

  /**
   * Get miners count
   */
  async getMinersCount(): Promise<number> {
    const p = this.getPrisma();
    return p.miner.count();
  }

  /**
   * Get total balance across all miners
   */
  async getTotalBalance(): Promise<bigint> {
    const p = this.getPrisma();
    const result = await p.miner.aggregate({
      _sum: { balance: true },
    });
    return result._sum.balance ?? BigInt(0);
  }

  /**
   * Get aggregated share stats by miner
   */
  async getShareStatsByMiner(): Promise<Map<string, { count: number; totalDifficulty: number }>> {
    const p = this.getPrisma();
    const results = await p.share.groupBy({
      by: ['minerId'],
      where: { isValid: true },
      _count: { _all: true },
      _sum: { difficulty: true },
    });

    const stats = new Map<string, { count: number; totalDifficulty: number }>();
    for (const row of results) {
      stats.set(row.minerId, {
        count: row._count._all,
        totalDifficulty: row._sum.difficulty ?? 0,
      });
    }
    return stats;
  }

  // ===========================================================================
  // RAW QUERY (for backward compatibility)
  // ===========================================================================

  /**
   * Execute a raw SQL query (for edge cases)
   */
  async query<T = unknown>(text: string, params?: unknown[]): Promise<{ rows: T[] }> {
    const p = this.getPrisma();
    const results = await p.$queryRawUnsafe<T[]>(text, ...(params ?? []));
    return { rows: results };
  }

  // ===========================================================================
  // PRIVATE MAPPERS
  // ===========================================================================

  private mapMiner(r: {
    id: number;
    minerId: string;
    workerName: string | null;
    balance: bigint;
    totalPaid: bigint;
    totalEarned: bigint;
    isStealth: boolean;
    stealthScanPubkey: Buffer | null;
    stealthSpendPubkey: Buffer | null;
    payoutAddress: string | null;
    firstSeenAt: Date;
    lastShareAt: Date | null;
  }): MinerRecord {
    return {
      id: r.id,
      miner_id: r.minerId,
      worker_name: r.workerName,
      balance: r.balance.toString(),
      total_paid: r.totalPaid.toString(),
      total_earned: r.totalEarned.toString(),
      is_stealth: r.isStealth,
      stealth_scan_pubkey: r.stealthScanPubkey,
      stealth_spend_pubkey: r.stealthSpendPubkey,
      payout_address: r.payoutAddress,
      first_seen_at: r.firstSeenAt,
      last_share_at: r.lastShareAt,
    };
  }

  private mapShare(r: {
    id: bigint;
    minerId: string;
    workerName: string | null;
    jobId: string;
    nonce: string;
    difficulty: number;
    shareDiff: number;
    isValid: boolean;
    isBlock: boolean;
    blockHash: string | null;
    blockDaaScore: bigint | null;
    blockReward: bigint | null;
    createdAt: Date;
  }): ShareRecord {
    return {
      id: r.id.toString(),
      miner_id: r.minerId,
      worker_name: r.workerName,
      job_id: r.jobId,
      nonce: r.nonce,
      difficulty: r.difficulty,
      share_diff: r.shareDiff,
      is_valid: r.isValid,
      is_block: r.isBlock,
      block_hash: r.blockHash,
      block_daa_score: r.blockDaaScore?.toString() ?? null,
      block_reward: r.blockReward?.toString() ?? null,
      created_at: r.createdAt,
    };
  }

  private mapBlock(r: {
    id: number;
    blockHash: string;
    daaScore: bigint;
    blueScore: bigint | null;
    minerId: string;
    workerName: string | null;
    rewardAmount: bigint;
    feeAmount: bigint;
    status: string;
    confirmationCount: number;
    maturityDaaScore: bigint | null;
    foundAt: Date;
    confirmedAt: Date | null;
  }): BlockRecord {
    return {
      id: r.id,
      block_hash: r.blockHash,
      daa_score: r.daaScore.toString(),
      blue_score: r.blueScore?.toString() ?? null,
      miner_id: r.minerId,
      worker_name: r.workerName,
      reward_amount: r.rewardAmount.toString(),
      fee_amount: r.feeAmount.toString(),
      status: r.status as BlockRecord['status'],
      confirmation_count: r.confirmationCount,
      maturity_daa_score: r.maturityDaaScore?.toString() ?? null,
      found_at: r.foundAt,
      confirmed_at: r.confirmedAt,
    };
  }

  private mapStealthPayout(r: {
    id: number;
    minerId: string;
    workerName: string | null;
    amount: bigint;
    ephemeralPubkey: Buffer;
    viewTag: number;
    destinationPubkey: Buffer;
    transactionId: string | null;
    outputIndex: number | null;
    blockHash: string | null;
    blockDaaScore: bigint | null;
    status: string;
    errorMessage: string | null;
    retryCount: number;
    createdAt: Date;
    confirmedAt: Date | null;
  }): StealthPayoutRecord {
    return {
      id: r.id,
      miner_id: r.minerId,
      worker_name: r.workerName,
      amount: r.amount.toString(),
      ephemeral_pubkey: r.ephemeralPubkey,
      view_tag: r.viewTag,
      destination_pubkey: r.destinationPubkey,
      transaction_id: r.transactionId,
      output_index: r.outputIndex,
      block_hash: r.blockHash,
      block_daa_score: r.blockDaaScore?.toString() ?? null,
      status: r.status as StealthPayoutRecord['status'],
      error_message: r.errorMessage,
      retry_count: r.retryCount,
      created_at: r.createdAt,
      confirmed_at: r.confirmedAt,
    };
  }
}

// =============================================================================
// SINGLETON INSTANCE
// =============================================================================

let dbInstance: E2EDatabase | null = null;

/**
 * Get shared database instance
 */
export async function getDatabase(): Promise<E2EDatabase> {
  if (!dbInstance) {
    dbInstance = new E2EDatabase();
    await dbInstance.connect();
  }
  return dbInstance;
}

/**
 * Close shared database instance
 */
export async function closeDatabase(): Promise<void> {
  if (dbInstance) {
    await dbInstance.close();
    dbInstance = null;
  }
}
