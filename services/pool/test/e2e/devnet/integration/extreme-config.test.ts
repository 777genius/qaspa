/**
 * Extreme Configuration Tests
 *
 * Tests edge cases with extreme pool configuration values.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { PoolTestHarness } from '../harness';
import { E2EDatabase, getDatabase, closeDatabase } from '../setup';
import type { RewardDistributedEvent } from '../../../../src/features/rewards/domain/events';

describe('Extreme Configuration Edge Cases', () => {
  let db: E2EDatabase;
  let harness: PoolTestHarness;

  beforeAll(async () => {
    db = await getDatabase();
  });

  afterAll(async () => {
    await closeDatabase();
  });

  beforeEach(async () => {
    await db.cleanup();
  });

  afterEach(async () => {
    if (harness) {
      await harness.cleanup();
    }
  });

  // ===========================================================================
  // POOL FEE EDGE CASES
  // ===========================================================================

  describe('Pool Fee Edge Cases', () => {
    it('should give 100% to miners when poolFeePercent = 0', async () => {
      harness = await PoolTestHarness.create(db, {
        confirmationsRequired: 10,
        poolFeePercent: 0, // Zero pool fee
        pplnsWindowSize: 1000,
        minSharesForPplns: 1,
      });

      await db.insertMiner({ minerId: 'miner1' });

      // Add shares for PPLNS
      for (let i = 0; i < 10; i++) {
        await db.insertShare({
          minerId: 'miner1',
          workerName: 'worker1',
          jobId: `job_${i}`,
          nonce: `nonce_${i}`,
          difficulty: 1000,
          shareDiff: 1000,
          isValid: true,
          isBlock: false,
          blockDaaScore: harness.getCurrentDaaScore(),
        });
      }

      const blockReward = 500_00000000n;
      const blockResult = await harness.simulateBlockFound('miner1', blockReward);

      harness.network.addBlockToChain(blockResult.blockHash);
      await harness.advanceDaaScore(15n);

      await harness.triggerBlockConfirmation();

      // With 0% pool fee, miner gets 100%
      const minerBalance = await db.getMinerBalance('miner1');
      expect(minerBalance).toBe(blockReward);
    });

    it('should handle poolFeePercent = 50 (half to pool)', async () => {
      harness = await PoolTestHarness.create(db, {
        confirmationsRequired: 10,
        poolFeePercent: 50,
        pplnsWindowSize: 1000,
        minSharesForPplns: 1,
      });

      await db.insertMiner({ minerId: 'miner1' });

      for (let i = 0; i < 10; i++) {
        await db.insertShare({
          minerId: 'miner1',
          workerName: 'worker1',
          jobId: `job_${i}`,
          nonce: `nonce_${i}`,
          difficulty: 1000,
          shareDiff: 1000,
          isValid: true,
          isBlock: false,
          blockDaaScore: harness.getCurrentDaaScore(),
        });
      }

      const blockReward = 500_00000000n;
      const blockResult = await harness.simulateBlockFound('miner1', blockReward);

      harness.network.addBlockToChain(blockResult.blockHash);
      await harness.advanceDaaScore(15n);

      await harness.triggerBlockConfirmation();

      // With 50% pool fee, miner gets 50%
      const minerBalance = await db.getMinerBalance('miner1');
      expect(minerBalance).toBe(blockReward / 2n);
    });

    it('should handle poolFeePercent = 99 (almost all to pool)', async () => {
      harness = await PoolTestHarness.create(db, {
        confirmationsRequired: 10,
        poolFeePercent: 99,
        pplnsWindowSize: 1000,
        minSharesForPplns: 1,
      });

      await db.insertMiner({ minerId: 'miner1' });

      for (let i = 0; i < 10; i++) {
        await db.insertShare({
          minerId: 'miner1',
          workerName: 'worker1',
          jobId: `job_${i}`,
          nonce: `nonce_${i}`,
          difficulty: 1000,
          shareDiff: 1000,
          isValid: true,
          isBlock: false,
          blockDaaScore: harness.getCurrentDaaScore(),
        });
      }

      const blockReward = 500_00000000n;
      const blockResult = await harness.simulateBlockFound('miner1', blockReward);

      harness.network.addBlockToChain(blockResult.blockHash);
      await harness.advanceDaaScore(15n);

      await harness.triggerBlockConfirmation();

      // With 99% pool fee, miner gets 1%
      const expectedMinerReward = blockReward / 100n; // 1%
      const minerBalance = await db.getMinerBalance('miner1');
      expect(minerBalance).toBe(expectedMinerReward);
    });
  });

  // ===========================================================================
  // CONFIRMATIONS EDGE CASES
  // ===========================================================================

  describe('Confirmations Edge Cases', () => {
    it('should work with confirmationsRequired = 1 (minimum)', async () => {
      harness = await PoolTestHarness.create(db, {
        confirmationsRequired: 1,
        poolFeePercent: 1,
      });

      await db.insertMiner({ minerId: 'miner1' });

      const blockResult = await harness.simulateBlockFound('miner1', 500_00000000n);

      harness.network.addBlockToChain(blockResult.blockHash);

      // Advance just 1 DAA score
      await harness.advanceDaaScore(1n);

      const result = await harness.triggerBlockConfirmation();
      expect(result.confirmed).toBe(1);

      const dbBlock = await db.getBlock(blockResult.blockHash);
      expect(dbBlock!.status).toBe('CONFIRMED');
    });

    it('should handle confirmationsRequired = 0 as error', async () => {
      // confirmationsRequired = 0 triggers error in Block.setMaturityDaaScore
      // The error is caught and returned as errors count, not thrown
      harness = await PoolTestHarness.create(db, {
        confirmationsRequired: 0,
        poolFeePercent: 1,
      });

      await db.insertMiner({ minerId: 'miner1' });

      const blockResult = await harness.simulateBlockFound('miner1', 500_00000000n);

      harness.network.addBlockToChain(blockResult.blockHash);

      // Error is caught internally and returned in result
      const result = await harness.triggerBlockConfirmation();
      expect(result.errors).toBe(1);
      expect(result.confirmed).toBe(0);

      // Block should remain PENDING
      const dbBlock = await db.getBlock(blockResult.blockHash);
      expect(dbBlock!.status).toBe('PENDING');
    });

    it('should handle very high confirmationsRequired', async () => {
      harness = await PoolTestHarness.create(db, {
        confirmationsRequired: 1000,
        poolFeePercent: 1,
      });

      await db.insertMiner({ minerId: 'miner1' });

      const blockResult = await harness.simulateBlockFound('miner1', 500_00000000n);

      harness.network.addBlockToChain(blockResult.blockHash);

      // Advance less than required
      await harness.advanceDaaScore(500n);

      let result = await harness.triggerBlockConfirmation();
      expect(result.confirmed).toBe(0);

      // Now advance past threshold
      await harness.advanceDaaScore(600n);

      result = await harness.triggerBlockConfirmation();
      expect(result.confirmed).toBe(1);
    });
  });

  // ===========================================================================
  // MULTI-MINER PPLNS DISTRIBUTION
  // ===========================================================================

  describe('Multi-Miner Distribution', () => {
    it('should distribute proportionally to multiple miners', async () => {
      harness = await PoolTestHarness.create(db, {
        confirmationsRequired: 10,
        poolFeePercent: 0, // No pool fee for easier calculation
        pplnsWindowSize: 100,
        minSharesForPplns: 1,
      });

      await db.insertMiner({ minerId: 'miner1' });
      await db.insertMiner({ minerId: 'miner2' });
      await db.insertMiner({ minerId: 'miner3' });

      // miner1: 50 shares, miner2: 30 shares, miner3: 20 shares
      for (let i = 0; i < 50; i++) {
        await db.insertShare({
          minerId: 'miner1',
          workerName: 'worker1',
          jobId: `m1_job_${i}`,
          nonce: `nonce_${i}`,
          difficulty: 1000,
          shareDiff: 1000,
          isValid: true,
          isBlock: false,
          blockDaaScore: harness.getCurrentDaaScore(),
        });
      }

      for (let i = 0; i < 30; i++) {
        await db.insertShare({
          minerId: 'miner2',
          workerName: 'worker1',
          jobId: `m2_job_${i}`,
          nonce: `nonce_${i}`,
          difficulty: 1000,
          shareDiff: 1000,
          isValid: true,
          isBlock: false,
          blockDaaScore: harness.getCurrentDaaScore(),
        });
      }

      for (let i = 0; i < 20; i++) {
        await db.insertShare({
          minerId: 'miner3',
          workerName: 'worker1',
          jobId: `m3_job_${i}`,
          nonce: `nonce_${i}`,
          difficulty: 1000,
          shareDiff: 1000,
          isValid: true,
          isBlock: false,
          blockDaaScore: harness.getCurrentDaaScore(),
        });
      }

      const blockReward = 100_00000000n; // 100 QASPA for easy math
      const blockResult = await harness.simulateBlockFound('miner1', blockReward);

      harness.network.addBlockToChain(blockResult.blockHash);
      await harness.advanceDaaScore(15n);

      await harness.triggerBlockConfirmation();

      // Proportional distribution: 50%, 30%, 20%
      const miner1Balance = await db.getMinerBalance('miner1');
      const miner2Balance = await db.getMinerBalance('miner2');
      const miner3Balance = await db.getMinerBalance('miner3');

      // Allow for rounding (dust goes to one miner)
      const totalDistributed = miner1Balance + miner2Balance + miner3Balance;
      expect(totalDistributed).toBe(blockReward);

      // Check proportions (with some tolerance for rounding)
      expect(miner1Balance).toBeGreaterThanOrEqual((blockReward * 49n) / 100n);
      expect(miner1Balance).toBeLessThanOrEqual((blockReward * 51n) / 100n);

      expect(miner2Balance).toBeGreaterThanOrEqual((blockReward * 29n) / 100n);
      expect(miner2Balance).toBeLessThanOrEqual((blockReward * 31n) / 100n);

      expect(miner3Balance).toBeGreaterThanOrEqual((blockReward * 19n) / 100n);
      expect(miner3Balance).toBeLessThanOrEqual((blockReward * 21n) / 100n);
    });

    it('should handle single miner with all shares', async () => {
      harness = await PoolTestHarness.create(db, {
        confirmationsRequired: 10,
        poolFeePercent: 1,
        pplnsWindowSize: 100,
        minSharesForPplns: 1,
      });

      await db.insertMiner({ minerId: 'miner1' });
      await db.insertMiner({ minerId: 'miner2' });

      // Only miner1 has shares
      for (let i = 0; i < 50; i++) {
        await db.insertShare({
          minerId: 'miner1',
          workerName: 'worker1',
          jobId: `job_${i}`,
          nonce: `nonce_${i}`,
          difficulty: 1000,
          shareDiff: 1000,
          isValid: true,
          isBlock: false,
          blockDaaScore: harness.getCurrentDaaScore(),
        });
      }

      const blockReward = 500_00000000n;
      // Block found by miner2 who has no shares
      const blockResult = await harness.simulateBlockFound('miner2', blockReward);

      harness.network.addBlockToChain(blockResult.blockHash);
      await harness.advanceDaaScore(15n);

      await harness.triggerBlockConfirmation();

      // miner1 gets all rewards (minus pool fee) because they have all shares
      const miner1Balance = await db.getMinerBalance('miner1');
      const miner2Balance = await db.getMinerBalance('miner2');

      const expectedReward = blockReward - (blockReward / 100n);
      expect(miner1Balance).toBe(expectedReward);
      expect(miner2Balance).toBe(0n);
    });
  });

  // ===========================================================================
  // INVALID SHARES HANDLING
  // ===========================================================================

  describe('Invalid Shares Handling', () => {
    it('should ignore invalid shares in PPLNS calculation', async () => {
      harness = await PoolTestHarness.create(db, {
        confirmationsRequired: 10,
        poolFeePercent: 0,
        pplnsWindowSize: 100,
        minSharesForPplns: 1,
      });

      await db.insertMiner({ minerId: 'miner1' });
      await db.insertMiner({ minerId: 'miner2' });

      // miner1: 10 valid shares
      for (let i = 0; i < 10; i++) {
        await db.insertShare({
          minerId: 'miner1',
          workerName: 'worker1',
          jobId: `m1_job_${i}`,
          nonce: `nonce_${i}`,
          difficulty: 1000,
          shareDiff: 1000,
          isValid: true,
          isBlock: false,
          blockDaaScore: harness.getCurrentDaaScore(),
        });
      }

      // miner2: 100 INVALID shares (should be ignored)
      for (let i = 0; i < 100; i++) {
        await db.insertShare({
          minerId: 'miner2',
          workerName: 'worker1',
          jobId: `m2_job_${i}`,
          nonce: `nonce_${i}`,
          difficulty: 1000,
          shareDiff: 1000,
          isValid: false, // Invalid!
          isBlock: false,
          blockDaaScore: harness.getCurrentDaaScore(),
        });
      }

      const blockReward = 100_00000000n;
      const blockResult = await harness.simulateBlockFound('miner1', blockReward);

      harness.network.addBlockToChain(blockResult.blockHash);
      await harness.advanceDaaScore(15n);

      await harness.triggerBlockConfirmation();

      // miner1 should get 100% (only valid shares count)
      const miner1Balance = await db.getMinerBalance('miner1');
      const miner2Balance = await db.getMinerBalance('miner2');

      expect(miner1Balance).toBe(blockReward);
      expect(miner2Balance).toBe(0n);
    });

    it('should ignore zero-difficulty shares', async () => {
      harness = await PoolTestHarness.create(db, {
        confirmationsRequired: 10,
        poolFeePercent: 0,
        pplnsWindowSize: 100,
        minSharesForPplns: 1,
      });

      await db.insertMiner({ minerId: 'miner1' });
      await db.insertMiner({ minerId: 'miner2' });

      // miner1: 10 valid shares with difficulty
      for (let i = 0; i < 10; i++) {
        await db.insertShare({
          minerId: 'miner1',
          workerName: 'worker1',
          jobId: `m1_job_${i}`,
          nonce: `nonce_${i}`,
          difficulty: 1000,
          shareDiff: 1000,
          isValid: true,
          isBlock: false,
          blockDaaScore: harness.getCurrentDaaScore(),
        });
      }

      // miner2: shares with zero difficulty (should be ignored)
      for (let i = 0; i < 100; i++) {
        await db.insertShare({
          minerId: 'miner2',
          workerName: 'worker1',
          jobId: `m2_job_${i}`,
          nonce: `nonce_${i}`,
          difficulty: 0, // Zero difficulty!
          shareDiff: 0,
          isValid: true,
          isBlock: false,
          blockDaaScore: harness.getCurrentDaaScore(),
        });
      }

      const blockReward = 100_00000000n;
      const blockResult = await harness.simulateBlockFound('miner1', blockReward);

      harness.network.addBlockToChain(blockResult.blockHash);
      await harness.advanceDaaScore(15n);

      await harness.triggerBlockConfirmation();

      // miner1 should get 100%
      const miner1Balance = await db.getMinerBalance('miner1');
      expect(miner1Balance).toBe(blockReward);
    });
  });
});
