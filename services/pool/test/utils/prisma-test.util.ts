/**
 * Prisma Test Utilities
 *
 * Helpers for E2E testing with Prisma.
 */

import { getPrismaClient } from '../../src/core/infrastructure';

/**
 * Get Prisma client for testing
 */
export function getTestPrismaClient() {
  return getPrismaClient();
}

/**
 * Clean up test data before/after tests
 */
export async function cleanupTestData(): Promise<void> {
  const prisma = getPrismaClient();

  // Delete in correct order (respecting foreign keys)
  await prisma.$transaction([
    prisma.stealthPayout.deleteMany(),
    prisma.regularPayout.deleteMany(),
    prisma.minerReward.deleteMany(),
    prisma.rewardDistribution.deleteMany(),
    prisma.share.deleteMany(),
    prisma.workerStats.deleteMany(),
    prisma.hashrateHistory.deleteMany(),
    prisma.poolStats.deleteMany(),
    prisma.block.deleteMany(),
    prisma.miner.deleteMany(),
  ]);
}

/**
 * Create test block
 */
export async function createTestBlock(
  data: {
    blockHash?: string;
    daaScore?: bigint;
    minerId?: string;
    status?: string;
  } = {}
) {
  const prisma = getPrismaClient();

  // Ensure miner exists
  const minerId = data.minerId ?? 'test-miner-1';
  await prisma.miner.upsert({
    where: { minerId },
    create: {
      minerId,
      workerName: 'default',
      balance: BigInt(0),
      totalPaid: BigInt(0),
      totalEarned: BigInt(0),
      isStealth: false,
    },
    update: {},
  });

  return prisma.block.create({
    data: {
      blockHash: data.blockHash ?? `test-hash-${Date.now()}`,
      daaScore: data.daaScore ?? BigInt(1000000),
      minerId,
      rewardAmount: BigInt(1000000000),
      feeAmount: BigInt(0),
      status: data.status ?? 'PENDING',
      confirmationCount: 0,
    },
  });
}

/**
 * Create test miner
 */
export async function createTestMiner(
  data: {
    minerId?: string;
    balance?: bigint;
    isStealth?: boolean;
  } = {}
) {
  const prisma = getPrismaClient();

  return prisma.miner.create({
    data: {
      minerId: data.minerId ?? `test-miner-${Date.now()}`,
      workerName: 'default',
      balance: data.balance ?? BigInt(0),
      totalPaid: BigInt(0),
      totalEarned: BigInt(0),
      isStealth: data.isStealth ?? false,
    },
  });
}

/**
 * Create test share
 */
export async function createTestShare(
  data: {
    minerId: string;
    workerName?: string;
    difficulty?: number;
  }
) {
  const prisma = getPrismaClient();

  return prisma.share.create({
    data: {
      minerId: data.minerId,
      workerName: data.workerName ?? 'default',
      difficulty: data.difficulty ?? 1.0,
      shareHash: `share-${Date.now()}-${Math.random()}`,
      nonce: BigInt(Math.floor(Math.random() * 1000000)),
      isBlock: false,
    },
  });
}
