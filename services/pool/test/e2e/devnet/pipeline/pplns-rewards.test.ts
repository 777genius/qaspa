/**
 * PPLNS Reward Distribution E2E Tests
 *
 * Tests PPLNS (Pay Per Last N Shares) reward calculation with real database.
 * Verifies proportional distribution based on share difficulty.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import {
  DEVNET_CONFIG,
  E2EDatabase,
  getDatabase,
  closeDatabase,
  type ShareInput,
} from '../setup';
import { PplnsStrategy, type ShareRepository } from '../../../../src/features/rewards/strategies/pplns.strategy';
import type { Share, ShareWindow, MinerShareStats } from '../../../../src/features/rewards/strategies/reward-strategy.interface';

// =============================================================================
// TEST SHARE REPOSITORY (uses real DB)
// =============================================================================

/**
 * Test implementation of ShareRepository that reads from real database
 */
class TestShareRepository implements ShareRepository {
  constructor(private db: E2EDatabase) {}

  async getLastNShares(windowSize: number, maxDaaScore: bigint): Promise<Share[]> {
    const result = await this.db.query<{
      id: string;
      miner_id: string;
      difficulty: number;
      block_daa_score: string | null;
      is_valid: boolean;
      created_at: Date;
    }>(
      `
      SELECT id, miner_id, difficulty, block_daa_score, is_valid, created_at
      FROM shares
      WHERE is_valid = true
        AND (block_daa_score IS NULL OR block_daa_score <= $1)
      ORDER BY id DESC
      LIMIT $2
      `,
      [maxDaaScore.toString(), windowSize]
    );

    return result.rows.map((row) => ({
      id: BigInt(row.id),
      minerId: row.miner_id,
      difficulty: row.difficulty,
      daaScore: row.block_daa_score ? BigInt(row.block_daa_score) : 0n,
      isValid: row.is_valid,
      createdAt: row.created_at,
    }));
  }

  async getShareWindowAggregated(
    maxDaaScore: bigint,
    windowSize: number
  ): Promise<Map<string, { shareCount: number; totalDifficulty: bigint }>> {
    // Use subquery to get last N shares, then aggregate
    const result = await this.db.query<{
      miner_id: string;
      share_count: string;
      total_difficulty: string;
    }>(
      `
      WITH window_shares AS (
        SELECT miner_id, difficulty
        FROM shares
        WHERE is_valid = true
          AND (block_daa_score IS NULL OR block_daa_score <= $1)
        ORDER BY id DESC
        LIMIT $2
      )
      SELECT
        miner_id,
        COUNT(*) as share_count,
        SUM(difficulty)::numeric as total_difficulty
      FROM window_shares
      GROUP BY miner_id
      `,
      [maxDaaScore.toString(), windowSize]
    );

    const stats = new Map<string, { shareCount: number; totalDifficulty: bigint }>();
    for (const row of result.rows) {
      stats.set(row.miner_id, {
        shareCount: parseInt(row.share_count, 10),
        totalDifficulty: BigInt(Math.floor(parseFloat(row.total_difficulty))),
      });
    }
    return stats;
  }
}

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

/**
 * Generate shares for a miner with specified total difficulty
 */
function generateShares(
  minerId: string,
  workerName: string,
  count: number,
  difficultyPerShare: number,
  baseDaaScore: bigint
): ShareInput[] {
  const shares: ShareInput[] = [];
  for (let i = 0; i < count; i++) {
    shares.push({
      minerId,
      workerName,
      jobId: `job-${minerId}-${i}`,
      nonce: `nonce-${minerId}-${i}`,
      difficulty: difficultyPerShare,
      shareDiff: difficultyPerShare,
      isValid: true,
      isBlock: false,
      blockDaaScore: baseDaaScore,
    });
  }
  return shares;
}

/**
 * Create share window from database shares
 */
function createShareWindow(shares: Share[]): ShareWindow {
  const minerShares = new Map<string, MinerShareStats>();
  let totalDifficulty = 0n;

  for (const share of shares) {
    const difficulty = BigInt(Math.trunc(share.difficulty));
    totalDifficulty += difficulty;

    const existing = minerShares.get(share.minerId);
    if (existing) {
      existing.shareCount++;
      existing.totalDifficulty += difficulty;
    } else {
      minerShares.set(share.minerId, {
        minerId: share.minerId,
        shareCount: 1,
        totalDifficulty: difficulty,
        percentage: 0,
      });
    }
  }

  // Calculate percentages
  for (const [, stats] of minerShares) {
    stats.percentage = totalDifficulty > 0n
      ? Number((stats.totalDifficulty * 10000n) / totalDifficulty) / 100
      : 0;
  }

  return {
    shares,
    totalDifficulty,
    minerShares,
    uniqueMiners: minerShares.size,
    windowStart: shares.length > 0 ? shares[shares.length - 1].createdAt : new Date(),
    windowEnd: shares.length > 0 ? shares[0].createdAt : new Date(),
  };
}

// =============================================================================
// TESTS
// =============================================================================

describe('PPLNS Reward Distribution (Real Database)', () => {
  let db: E2EDatabase;
  let shareRepo: TestShareRepository;

  beforeAll(async () => {
    db = await getDatabase();
    shareRepo = new TestShareRepository(db);
  });

  afterAll(async () => {
    await closeDatabase();
  });

  beforeEach(async () => {
    // Clean up before each test
    await db.cleanup();
  });

  // ===========================================================================
  // PROPORTIONAL DISTRIBUTION
  // ===========================================================================

  describe('Proportional Distribution', () => {
    it('should distribute rewards proportionally to share difficulty', async () => {
      // Setup: 3 miners with 50%, 30%, 20% of shares
      const miner1 = 'kaspadev:miner1-pplns-test';
      const miner2 = 'kaspadev:miner2-pplns-test';
      const miner3 = 'kaspadev:miner3-pplns-test';
      const baseDaaScore = 10000n;

      // Insert miners
      await db.insertMiner({ minerId: miner1, workerName: 'w1' });
      await db.insertMiner({ minerId: miner2, workerName: 'w2' });
      await db.insertMiner({ minerId: miner3, workerName: 'w3' });

      // Insert shares: 50 + 30 + 20 = 100 shares, each with difficulty 100
      // miner1: 50 shares * 100 diff = 5000 total (50%)
      // miner2: 30 shares * 100 diff = 3000 total (30%)
      // miner3: 20 shares * 100 diff = 2000 total (20%)
      const allShares: ShareInput[] = [
        ...generateShares(miner1, 'w1', 50, 100, baseDaaScore),
        ...generateShares(miner2, 'w2', 30, 100, baseDaaScore),
        ...generateShares(miner3, 'w3', 20, 100, baseDaaScore),
      ];

      await db.insertShares(allShares);

      // Create PPLNS strategy with real share repository
      const pplns = new PplnsStrategy(
        { windowSize: 1000, minSharesForPplns: 10 },
        shareRepo
      );

      // Calculate rewards for 500 QAS block with 1% fee
      const blockReward = 500_00000000n; // 500 QAS in sompi
      const poolFeePercent = 1;

      // Get shares from DB
      const shares = await shareRepo.getLastNShares(1000, baseDaaScore + 1n);
      const shareWindow = createShareWindow(shares);

      const distribution = await pplns.calculateRewards(blockReward, poolFeePercent, {
        blockHash: 'test-block-hash',
        blockDaaScore: baseDaaScore + 1n,
        finderId: miner1,
        shares: shareWindow,
      });

      // Verify
      expect(distribution.strategyName).toBe('PPLNS');
      expect(distribution.rewards.size).toBe(3);

      const miner1Reward = distribution.rewards.get(miner1) ?? 0n;
      const miner2Reward = distribution.rewards.get(miner2) ?? 0n;
      const miner3Reward = distribution.rewards.get(miner3) ?? 0n;

      // Pool fee should be 1% of 500 QAS = 5 QAS
      expect(distribution.poolFeeAmount).toBe(blockReward / 100n);

      // Distributable = 500 - 5 = 495 QAS
      const distributable = blockReward - distribution.poolFeeAmount;

      // Check proportions (with 1% tolerance for rounding)
      const totalRewards = miner1Reward + miner2Reward + miner3Reward;
      expect(totalRewards + distribution.dustAmount).toBe(distributable);

      // miner1 should get ~50% = ~247.5 QAS
      const miner1Percent = Number(miner1Reward * 100n / totalRewards);
      expect(miner1Percent).toBeCloseTo(50, 0);

      // miner2 should get ~30% = ~148.5 QAS
      const miner2Percent = Number(miner2Reward * 100n / totalRewards);
      expect(miner2Percent).toBeCloseTo(30, 0);

      // miner3 should get ~20% = ~99 QAS
      const miner3Percent = Number(miner3Reward * 100n / totalRewards);
      expect(miner3Percent).toBeCloseTo(20, 0);
    });

    it('should handle different difficulty per share', async () => {
      const miner1 = 'kaspadev:high-diff-miner';
      const miner2 = 'kaspadev:low-diff-miner';
      const baseDaaScore = 20000n;

      await db.insertMiner({ minerId: miner1, workerName: 'hw' });
      await db.insertMiner({ minerId: miner2, workerName: 'lw' });

      // miner1: 10 shares * 1000 diff = 10000 total (50%)
      // miner2: 100 shares * 100 diff = 10000 total (50%)
      // Same total difficulty, different share counts
      const shares: ShareInput[] = [
        ...generateShares(miner1, 'hw', 10, 1000, baseDaaScore),
        ...generateShares(miner2, 'lw', 100, 100, baseDaaScore),
      ];

      await db.insertShares(shares);

      const pplns = new PplnsStrategy(
        { windowSize: 1000, minSharesForPplns: 10 },
        shareRepo
      );

      const dbShares = await shareRepo.getLastNShares(1000, baseDaaScore + 1n);
      const shareWindow = createShareWindow(dbShares);

      const distribution = await pplns.calculateRewards(100_00000000n, 0, {
        blockHash: 'test-diff-block',
        blockDaaScore: baseDaaScore + 1n,
        finderId: miner1,
        shares: shareWindow,
      });

      const miner1Reward = distribution.rewards.get(miner1) ?? 0n;
      const miner2Reward = distribution.rewards.get(miner2) ?? 0n;

      // Both should get approximately 50% each
      const ratio = Number(miner1Reward * 100n / (miner1Reward + miner2Reward));
      expect(ratio).toBeCloseTo(50, 1);
    });
  });

  // ===========================================================================
  // SOLO FALLBACK
  // ===========================================================================

  describe('Solo Fallback', () => {
    it('should fallback to SOLO when shares < minSharesForPplns', async () => {
      const finder = 'kaspadev:solo-finder';
      const baseDaaScore = 30000n;

      await db.insertMiner({ minerId: finder, workerName: 'solo' });

      // Only 5 shares (less than minSharesForPplns = 10)
      const shares = generateShares(finder, 'solo', 5, 100, baseDaaScore);
      await db.insertShares(shares);

      const pplns = new PplnsStrategy(
        { windowSize: 1000, minSharesForPplns: 10 },
        shareRepo
      );

      const dbShares = await shareRepo.getLastNShares(1000, baseDaaScore + 1n);
      const shareWindow = createShareWindow(dbShares);

      const distribution = await pplns.calculateRewards(200_00000000n, 1, {
        blockHash: 'solo-fallback-block',
        blockDaaScore: baseDaaScore + 1n,
        finderId: finder,
        shares: shareWindow,
      });

      // Should use solo fallback
      expect(distribution.strategyName).toContain('solo_fallback');
      expect(distribution.rewards.size).toBe(1);

      // Finder gets all (minus pool fee)
      const finderReward = distribution.rewards.get(finder) ?? 0n;
      const expectedReward = 200_00000000n - (200_00000000n / 100n);
      expect(finderReward).toBe(expectedReward);
    });

    it('should use PPLNS when shares >= minSharesForPplns', async () => {
      const miner = 'kaspadev:pplns-miner';
      const baseDaaScore = 40000n;

      await db.insertMiner({ minerId: miner, workerName: 'w' });

      // Exactly 10 shares (equals minSharesForPplns)
      const shares = generateShares(miner, 'w', 10, 100, baseDaaScore);
      await db.insertShares(shares);

      const pplns = new PplnsStrategy(
        { windowSize: 1000, minSharesForPplns: 10 },
        shareRepo
      );

      const dbShares = await shareRepo.getLastNShares(1000, baseDaaScore + 1n);
      const shareWindow = createShareWindow(dbShares);

      const distribution = await pplns.calculateRewards(100_00000000n, 0, {
        blockHash: 'pplns-threshold-block',
        blockDaaScore: baseDaaScore + 1n,
        finderId: miner,
        shares: shareWindow,
      });

      // Should use PPLNS, not solo fallback
      expect(distribution.strategyName).toBe('PPLNS');
    });
  });

  // ===========================================================================
  // POOL FEE
  // ===========================================================================

  describe('Pool Fee Calculation', () => {
    it('should correctly deduct pool fee', async () => {
      const miner = 'kaspadev:fee-test-miner';
      const baseDaaScore = 50000n;

      await db.insertMiner({ minerId: miner, workerName: 'w' });

      const shares = generateShares(miner, 'w', 100, 100, baseDaaScore);
      await db.insertShares(shares);

      const pplns = new PplnsStrategy(
        { windowSize: 1000, minSharesForPplns: 10 },
        shareRepo
      );

      const dbShares = await shareRepo.getLastNShares(1000, baseDaaScore + 1n);
      const shareWindow = createShareWindow(dbShares);

      const blockReward = 1000_00000000n; // 1000 QAS
      const poolFeePercent = 2.5;

      const distribution = await pplns.calculateRewards(blockReward, poolFeePercent, {
        blockHash: 'fee-test-block',
        blockDaaScore: baseDaaScore + 1n,
        finderId: miner,
        shares: shareWindow,
      });

      // 2.5% of 1000 QAS = 25 QAS
      const expectedFee = (blockReward * 250n) / 10000n;
      expect(distribution.poolFeeAmount).toBe(expectedFee);

      // Miner should get the rest
      const minerReward = distribution.rewards.get(miner) ?? 0n;
      expect(minerReward + distribution.poolFeeAmount + distribution.dustAmount).toBe(blockReward);
    });

    it('should handle 0% pool fee', async () => {
      const miner = 'kaspadev:zero-fee-miner';
      const baseDaaScore = 60000n;

      await db.insertMiner({ minerId: miner, workerName: 'w' });

      const shares = generateShares(miner, 'w', 20, 100, baseDaaScore);
      await db.insertShares(shares);

      const pplns = new PplnsStrategy(
        { windowSize: 1000, minSharesForPplns: 10 },
        shareRepo
      );

      const dbShares = await shareRepo.getLastNShares(1000, baseDaaScore + 1n);
      const shareWindow = createShareWindow(dbShares);

      const blockReward = 500_00000000n;

      const distribution = await pplns.calculateRewards(blockReward, 0, {
        blockHash: 'zero-fee-block',
        blockDaaScore: baseDaaScore + 1n,
        finderId: miner,
        shares: shareWindow,
      });

      expect(distribution.poolFeeAmount).toBe(0n);

      const minerReward = distribution.rewards.get(miner) ?? 0n;
      expect(minerReward + distribution.dustAmount).toBe(blockReward);
    });
  });

  // ===========================================================================
  // DUST HANDLING
  // ===========================================================================

  describe('Dust Handling', () => {
    it('should assign dust to top miner', async () => {
      const miner1 = 'kaspadev:dust-miner-1';
      const miner2 = 'kaspadev:dust-miner-2';
      const miner3 = 'kaspadev:dust-miner-3';
      const baseDaaScore = 70000n;

      await db.insertMiner({ minerId: miner1, workerName: 'w1' });
      await db.insertMiner({ minerId: miner2, workerName: 'w2' });
      await db.insertMiner({ minerId: miner3, workerName: 'w3' });

      // Create shares where division will result in remainder
      // miner1: 33 shares (highest)
      // miner2: 33 shares
      // miner3: 34 shares
      const shares: ShareInput[] = [
        ...generateShares(miner1, 'w1', 33, 100, baseDaaScore),
        ...generateShares(miner2, 'w2', 33, 100, baseDaaScore),
        ...generateShares(miner3, 'w3', 34, 100, baseDaaScore),
      ];

      await db.insertShares(shares);

      const pplns = new PplnsStrategy(
        { windowSize: 1000, minSharesForPplns: 10 },
        shareRepo
      );

      const dbShares = await shareRepo.getLastNShares(1000, baseDaaScore + 1n);
      const shareWindow = createShareWindow(dbShares);

      // Use a reward that doesn't divide evenly
      const blockReward = 100_00000001n; // Odd number

      const distribution = await pplns.calculateRewards(blockReward, 0, {
        blockHash: 'dust-block',
        blockDaaScore: baseDaaScore + 1n,
        finderId: miner1,
        shares: shareWindow,
      });

      // Total should equal block reward
      const total = [...distribution.rewards.values()].reduce((a, b) => a + b, 0n);
      expect(total + distribution.dustAmount).toBe(blockReward);

      // Dust should be 0 (assigned to top miner)
      expect(distribution.dustAmount).toBe(0n);
    });
  });

  // ===========================================================================
  // WINDOW SIZE
  // ===========================================================================

  describe('Window Size', () => {
    it('should respect windowSize limit', async () => {
      const miner1 = 'kaspadev:window-old-miner';
      const miner2 = 'kaspadev:window-new-miner';
      const baseDaaScore = 80000n;

      await db.insertMiner({ minerId: miner1, workerName: 'w1' });
      await db.insertMiner({ minerId: miner2, workerName: 'w2' });

      // Insert 150 shares total
      // First 50 from miner1 (older, outside window of 100)
      // Then 100 from miner2 (newer, inside window)
      const oldShares = generateShares(miner1, 'w1', 50, 100, baseDaaScore);
      const newShares = generateShares(miner2, 'w2', 100, 100, baseDaaScore);

      await db.insertShares(oldShares);
      await db.insertShares(newShares);

      const pplns = new PplnsStrategy(
        { windowSize: 100, minSharesForPplns: 10 }, // Window of 100
        shareRepo
      );

      const dbShares = await shareRepo.getLastNShares(100, baseDaaScore + 1n);
      const shareWindow = createShareWindow(dbShares);

      const distribution = await pplns.calculateRewards(100_00000000n, 0, {
        blockHash: 'window-block',
        blockDaaScore: baseDaaScore + 1n,
        finderId: miner2,
        shares: shareWindow,
      });

      // Only miner2 should be in the window (last 100 shares)
      expect(distribution.rewards.size).toBe(1);
      expect(distribution.rewards.has(miner2)).toBe(true);
      expect(distribution.rewards.has(miner1)).toBe(false);
    });
  });

  // ===========================================================================
  // METADATA
  // ===========================================================================

  describe('Metadata', () => {
    it('should include correct metadata', async () => {
      const miner1 = 'kaspadev:meta-miner-1';
      const miner2 = 'kaspadev:meta-miner-2';
      const baseDaaScore = 90000n;

      await db.insertMiner({ minerId: miner1, workerName: 'w1' });
      await db.insertMiner({ minerId: miner2, workerName: 'w2' });

      const shares: ShareInput[] = [
        ...generateShares(miner1, 'w1', 60, 100, baseDaaScore),
        ...generateShares(miner2, 'w2', 40, 100, baseDaaScore),
      ];

      await db.insertShares(shares);

      const pplns = new PplnsStrategy(
        { windowSize: 500, minSharesForPplns: 10 },
        shareRepo
      );

      const dbShares = await shareRepo.getLastNShares(500, baseDaaScore + 1n);
      const shareWindow = createShareWindow(dbShares);

      const distribution = await pplns.calculateRewards(100_00000000n, 1, {
        blockHash: 'meta-block',
        blockDaaScore: baseDaaScore + 1n,
        finderId: miner1,
        shares: shareWindow,
      });

      expect(distribution.metadata).toBeDefined();
      expect(distribution.metadata?.windowSize).toBe(500);
      expect(distribution.metadata?.actualShareCount).toBe(100);
      expect(distribution.metadata?.uniqueMiners).toBe(2);
      expect(distribution.metadata?.totalDifficulty).toBe('10000');
    });
  });
});
