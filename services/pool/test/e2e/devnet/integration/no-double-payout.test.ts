/**
 * No Double Payout Test
 *
 * Verifies that miners receive rewards only once through the PPLNS distribution,
 * NOT twice (which was a bug when both OnBlockConfirmedHandler and
 * OnBlockConfirmedRewardHandler were registered).
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { PoolTestHarness } from '../harness';
import { E2EDatabase, getDatabase, closeDatabase, type ShareInput } from '../setup';
import type { RewardDistributedEvent } from '../../../../src/features/rewards/domain/events/reward-distributed.event';

describe('No Double Payout', () => {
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
    harness = await PoolTestHarness.create(db, {
      confirmationsRequired: 10,
      poolFeePercent: 2, // 2% pool fee for easy calculation
      pplnsWindowSize: 1000,
      minSharesForPplns: 10,
    });
  });

  afterEach(async () => {
    await harness.cleanup();
  });

  // ===========================================================================
  // HELPER FUNCTIONS
  // ===========================================================================

  function generateShares(
    minerId: string,
    count: number,
    difficulty: number = 100
  ): ShareInput[] {
    const shares: ShareInput[] = [];
    for (let i = 0; i < count; i++) {
      shares.push({
        minerId,
        workerName: 'worker1',
        jobId: `job_${minerId}_${Date.now()}_${i}`,
        nonce: `nonce_${minerId}_${Date.now()}_${i}`,
        difficulty,
        shareDiff: difficulty,
        isValid: true,
        isBlock: false,
      });
    }
    return shares;
  }

  // ===========================================================================
  // DOUBLE PAYOUT PREVENTION TESTS
  // ===========================================================================

  describe('Single Finder with 100% Shares', () => {
    it('should pay finder only once through PPLNS, not more than block reward minus pool fee', async () => {
      // Setup: single miner with 100% of shares
      await db.insertMiner({ minerId: 'finder' });
      await db.insertShares(generateShares('finder', 100));

      const initialBalance = await db.getMinerBalance('finder');
      expect(initialBalance).toBe(0n);

      // Block reward: 1000 coins
      const blockReward = 1000_00000000n;
      const block = await harness.simulateBlockFound('finder', blockReward);

      // Add to chain and confirm
      harness.network.addBlockToChain(block.blockHash);
      await harness.advanceDaaScore(15n);
      await harness.triggerBlockConfirmation();

      // Wait for reward distribution
      await harness.eventCollector.waitForEvent('reward.distributed', 5000);

      // Calculate expected maximum reward
      // Pool fee = 2% = 20 coins
      // Max reward = 1000 - 20 = 980 coins
      const poolFeePercent = harness.config.poolFeePercent;
      const poolFee = blockReward * BigInt(poolFeePercent) / 100n;
      const expectedMaxReward = blockReward - poolFee;

      const finderBalance = await db.getMinerBalance('finder');

      // CRITICAL: Finder should NOT receive more than (blockReward - poolFee)
      // If double payout bug exists, finder would get ~1960 coins instead of ~980
      expect(finderBalance).toBeLessThanOrEqual(expectedMaxReward);

      // Finder should get close to the max (accounting for dust)
      const dustTolerance = 1000n; // 1000 sompi tolerance
      expect(finderBalance).toBeGreaterThan(expectedMaxReward - dustTolerance);

      // Verify only one reward.distributed event was emitted
      const rewardEvents = harness.eventCollector.getEventsOfType<RewardDistributedEvent>('reward.distributed');
      expect(rewardEvents.length).toBe(1);

      // Verify the distribution details
      const event = rewardEvents[0];
      expect(event.distribution.poolFeeAmount).toBe(poolFee);
      expect(event.distribution.rewards.size).toBe(1);
      expect(event.distribution.rewards.has('finder')).toBe(true);
    });
  });

  describe('Finder with Partial Shares', () => {
    it('should pay finder proportionally, not double', async () => {
      // Setup: finder has 50% shares, other miner has 50%
      await db.insertMiner({ minerId: 'finder' });
      await db.insertMiner({ minerId: 'other' });

      await db.insertShares(generateShares('finder', 50));
      await db.insertShares(generateShares('other', 50));

      const blockReward = 1000_00000000n;
      const block = await harness.simulateBlockFound('finder', blockReward);

      harness.network.addBlockToChain(block.blockHash);
      await harness.advanceDaaScore(15n);
      await harness.triggerBlockConfirmation();

      await harness.eventCollector.waitForEvent('reward.distributed', 5000);

      // Pool fee = 2% = 20 coins
      // Distributable = 980 coins
      // Each should get ~490 coins (50%)
      const poolFeePercent = harness.config.poolFeePercent;
      const poolFee = blockReward * BigInt(poolFeePercent) / 100n;
      const distributable = blockReward - poolFee;
      const expectedPerMiner = distributable / 2n;

      const finderBalance = await db.getMinerBalance('finder');
      const otherBalance = await db.getMinerBalance('other');

      // Both should get approximately 50% each
      const tolerance = distributable / 20n; // 5% tolerance for rounding

      expect(finderBalance).toBeGreaterThan(expectedPerMiner - tolerance);
      expect(finderBalance).toBeLessThan(expectedPerMiner + tolerance);

      expect(otherBalance).toBeGreaterThan(expectedPerMiner - tolerance);
      expect(otherBalance).toBeLessThan(expectedPerMiner + tolerance);

      // Total distributed should not exceed block reward - pool fee
      const totalDistributed = finderBalance + otherBalance;
      expect(totalDistributed).toBeLessThanOrEqual(distributable);

      // CRITICAL: If double payout bug existed, finder would get extra ~490 coins
      // Total would be ~1470 instead of ~980
      expect(totalDistributed).toBeGreaterThan(distributable - 1000n); // accounting for dust
    });
  });

  describe('Multiple Blocks Same Finder', () => {
    it('should correctly accumulate rewards without double counting', async () => {
      await db.insertMiner({ minerId: 'miner1' });
      await db.insertShares(generateShares('miner1', 100));

      const initialBalance = await db.getMinerBalance('miner1');

      // Find 3 blocks
      const rewards = [300_00000000n, 400_00000000n, 500_00000000n];
      let totalRewards = 0n;

      for (const reward of rewards) {
        const block = await harness.simulateBlockFound('miner1', reward);
        harness.network.addBlockToChain(block.blockHash);
        totalRewards += reward;
        await harness.advanceDaaScore(2n);
      }

      await harness.advanceDaaScore(15n);
      await harness.triggerBlockConfirmation();

      // Wait for all 3 reward.distributed events
      await harness.eventCollector.waitForEventCount('reward.distributed', 3, 10000);

      const finalBalance = await db.getMinerBalance('miner1');

      // Total rewards = 1200 coins
      // Pool fee = 2% = 24 coins
      // Expected max = 1176 coins
      const poolFeePercent = harness.config.poolFeePercent;
      const totalPoolFee = totalRewards * BigInt(poolFeePercent) / 100n;
      const expectedMax = totalRewards - totalPoolFee;

      // Balance should not exceed expected max
      expect(finalBalance).toBeLessThanOrEqual(expectedMax);

      // Balance should be close to expected max (accounting for dust)
      expect(finalBalance).toBeGreaterThan(expectedMax - 3000n);
    });
  });

  describe('Event Count Verification', () => {
    it('should emit exactly one block.confirmed and one reward.distributed per block', async () => {
      await db.insertMiner({ minerId: 'miner1' });
      await db.insertShares(generateShares('miner1', 50));

      const block = await harness.simulateBlockFound('miner1', 500_00000000n);
      harness.network.addBlockToChain(block.blockHash);
      await harness.advanceDaaScore(15n);

      await harness.triggerBlockConfirmation();
      await harness.eventCollector.waitForEvent('reward.distributed', 5000);

      // Verify event counts
      const confirmedEvents = harness.eventCollector.getEventsOfType('block.confirmed');
      const rewardEvents = harness.eventCollector.getEventsOfType('reward.distributed');

      expect(confirmedEvents.length).toBe(1);
      expect(rewardEvents.length).toBe(1);

      // Verify no unexpected events
      const summary = harness.eventCollector.getSummary();
      expect(summary['block.confirmed']).toBe(1);
      expect(summary['reward.distributed']).toBe(1);
    });
  });
});
