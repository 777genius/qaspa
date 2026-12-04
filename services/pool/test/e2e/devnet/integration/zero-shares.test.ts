/**
 * Zero Shares Edge Case Tests
 *
 * Tests PPLNS behavior when there are no shares in the window.
 * Expected: fallback to SOLO mode (block finder gets all rewards).
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { PoolTestHarness } from '../harness';
import { E2EDatabase, getDatabase, closeDatabase } from '../setup';
import type { BlockConfirmedEvent } from '../../../../src/features/blocks/domain/events/block-confirmed.event';
import type { RewardDistributedEvent } from '../../../../src/features/rewards/domain/events';

describe('Zero Shares Edge Cases', () => {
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
  // ZERO SHARES FALLBACK TESTS
  // ===========================================================================

  describe('PPLNS Fallback to SOLO', () => {
    it('should give all rewards to block finder when no shares in window', async () => {
      harness = await PoolTestHarness.create(db, {
        confirmationsRequired: 10,
        pplnsWindowSize: 1000,
        minSharesForPplns: 10,
        poolFeePercent: 1,
      });

      // Insert miner but NO shares
      await db.insertMiner({ minerId: 'miner1' });

      // Simulate block found
      const blockReward = 500_00000000n; // 500 QASPA
      const blockResult = await harness.simulateBlockFound('miner1', blockReward);

      // Add to chain and mature
      harness.network.addBlockToChain(blockResult.blockHash);
      await harness.advanceDaaScore(15n);

      // Trigger confirmation
      const result = await harness.triggerBlockConfirmation();
      expect(result.confirmed).toBe(1);

      // Verify reward distribution event
      const rewardEvents = harness.eventCollector.getEventsOfType<RewardDistributedEvent>('reward.distributed');
      expect(rewardEvents.length).toBe(1);

      // With 1% pool fee, miner should get 99% of block reward
      const expectedMinerReward = blockReward - (blockReward / 100n);
      const minerBalance = await db.getMinerBalance('miner1');
      expect(minerBalance).toBe(expectedMinerReward);
    });

    it('should handle block found by unknown miner with no shares', async () => {
      harness = await PoolTestHarness.create(db, {
        confirmationsRequired: 10,
        pplnsWindowSize: 1000,
        poolFeePercent: 1,
      });

      // NO miners inserted, NO shares
      // Simulate block found by miner not in database
      const blockResult = await harness.simulateBlockFound('unknown_miner', 500_00000000n);

      harness.network.addBlockToChain(blockResult.blockHash);
      await harness.advanceDaaScore(15n);

      const result = await harness.triggerBlockConfirmation();

      // Block should be confirmed (block is valid)
      expect(result.confirmed).toBe(1);

      // Reward handler should create miner if not exists or handle gracefully
      const rewardEvents = harness.eventCollector.getEventsOfType('reward.distributed');
      expect(rewardEvents.length).toBe(1);
    });

    it('should use SOLO mode when shares below minSharesForPplns threshold', async () => {
      harness = await PoolTestHarness.create(db, {
        confirmationsRequired: 10,
        pplnsWindowSize: 1000,
        minSharesForPplns: 10, // Require 10 shares for PPLNS
        poolFeePercent: 1,
      });

      await db.insertMiner({ minerId: 'miner1' });
      await db.insertMiner({ minerId: 'miner2' });

      // Insert only 5 shares (below threshold)
      for (let i = 0; i < 5; i++) {
        await db.insertShare({
          minerId: 'miner2',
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

      // Block found by miner1 (who has no shares)
      const blockResult = await harness.simulateBlockFound('miner1', 500_00000000n);

      harness.network.addBlockToChain(blockResult.blockHash);
      await harness.advanceDaaScore(15n);

      const result = await harness.triggerBlockConfirmation();
      expect(result.confirmed).toBe(1);

      // With SOLO fallback, block finder (miner1) gets all rewards minus pool fee
      // miner2 gets nothing despite having some shares
      const miner1Balance = await db.getMinerBalance('miner1');
      const miner2Balance = await db.getMinerBalance('miner2');

      const expectedReward = 500_00000000n - (500_00000000n / 100n); // 99%
      expect(miner1Balance).toBe(expectedReward);
      expect(miner2Balance).toBe(0n);
    });
  });

  // ===========================================================================
  // EDGE CASE: WINDOW SIZE = 1
  // ===========================================================================

  describe('Minimal Window Size', () => {
    it('should work with pplnsWindowSize = 1', async () => {
      harness = await PoolTestHarness.create(db, {
        confirmationsRequired: 10,
        pplnsWindowSize: 1,
        minSharesForPplns: 1,
        poolFeePercent: 1,
      });

      await db.insertMiner({ minerId: 'miner1' });
      await db.insertMiner({ minerId: 'miner2' });

      // Insert 1 share from miner2 (exactly at window size)
      await db.insertShare({
        minerId: 'miner2',
        workerName: 'worker1',
        jobId: 'job_1',
        nonce: 'nonce_1',
        difficulty: 1000,
        shareDiff: 1000,
        isValid: true,
        isBlock: false,
        blockDaaScore: harness.getCurrentDaaScore(),
      });

      // Block found by miner1
      const blockResult = await harness.simulateBlockFound('miner1', 500_00000000n);

      harness.network.addBlockToChain(blockResult.blockHash);
      await harness.advanceDaaScore(15n);

      const result = await harness.triggerBlockConfirmation();
      expect(result.confirmed).toBe(1);

      // With windowSize=1 and 1 share from miner2, PPLNS should give miner2 all rewards
      const miner2Balance = await db.getMinerBalance('miner2');
      expect(miner2Balance).toBeGreaterThan(0n);
    });
  });

  // ===========================================================================
  // BLOCK REWARD EDGE CASES
  // ===========================================================================

  describe('Block Reward Edge Cases', () => {
    it('should handle zero block reward gracefully', async () => {
      harness = await PoolTestHarness.create(db, {
        confirmationsRequired: 10,
        poolFeePercent: 1,
      });

      await db.insertMiner({ minerId: 'miner1' });

      // Zero reward block (edge case)
      const blockResult = await harness.simulateBlockFound('miner1', 0n);

      harness.network.addBlockToChain(blockResult.blockHash);
      await harness.advanceDaaScore(15n);

      const result = await harness.triggerBlockConfirmation();

      // Block should still be confirmed
      expect(result.confirmed).toBe(1);

      // No rewards to distribute
      const minerBalance = await db.getMinerBalance('miner1');
      expect(minerBalance).toBe(0n);
    });

    it('should handle very small block reward (dust)', async () => {
      harness = await PoolTestHarness.create(db, {
        confirmationsRequired: 10,
        poolFeePercent: 1,
      });

      await db.insertMiner({ minerId: 'miner1' });

      // Very small reward - 1 sompi
      const blockResult = await harness.simulateBlockFound('miner1', 1n);

      harness.network.addBlockToChain(blockResult.blockHash);
      await harness.advanceDaaScore(15n);

      const result = await harness.triggerBlockConfirmation();
      expect(result.confirmed).toBe(1);

      // With 1% fee on 1 sompi, pool gets 0, miner gets 1
      const minerBalance = await db.getMinerBalance('miner1');
      expect(minerBalance).toBe(1n);
    });
  });
});
