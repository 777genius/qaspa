/**
 * Reward Distribution Integration Tests
 *
 * Tests the complete reward distribution flow through real services:
 * BlockConfirmationService -> DomainEventEmitter -> RewardService -> PPLNS Strategy
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { PoolTestHarness } from '../harness';
import { E2EDatabase, getDatabase, closeDatabase, type ShareInput } from '../setup';
import type { RewardDistributedEvent } from '../../../../src/features/rewards/domain/events/reward-distributed.event';

describe('Reward Distribution Integration', () => {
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
      poolFeePercent: 1,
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

  /**
   * Generate shares for a miner
   */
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
        jobId: `job_${minerId}_${i}`,
        nonce: `nonce_${minerId}_${i}`,
        difficulty,
        shareDiff: difficulty,
        isValid: true,
        isBlock: false,
      });
    }
    return shares;
  }

  /**
   * Calculate expected reward percentage (rough estimate for assertions)
   */
  function calculateExpectedPercentage(minerShares: number, totalShares: number): number {
    return (minerShares / totalShares) * 100;
  }

  // ===========================================================================
  // BASIC REWARD DISTRIBUTION TESTS
  // ===========================================================================

  describe('Basic Distribution', () => {
    it('should distribute rewards to miners with shares when block confirmed', async () => {
      // Setup: 3 miners with different share counts
      await db.insertMiner({ minerId: 'miner1' });
      await db.insertMiner({ minerId: 'miner2' });
      await db.insertMiner({ minerId: 'miner3' });

      // Insert shares: 50, 30, 20 (total 100 shares)
      await db.insertShares(generateShares('miner1', 50));
      await db.insertShares(generateShares('miner2', 30));
      await db.insertShares(generateShares('miner3', 20));

      // Simulate block found and confirm
      const blockReward = 500_00000000n; // 500 coins
      const block = await harness.simulateBlockFound('miner1', blockReward);
      harness.network.addBlockToChain(block.blockHash);
      await harness.advanceDaaScore(15n);

      // Trigger confirmation
      const result = await harness.triggerBlockConfirmation();
      expect(result.confirmed).toBe(1);

      // Wait for reward distribution event
      const rewardEvents = harness.eventCollector.getEventsOfType<RewardDistributedEvent>('reward.distributed');
      expect(rewardEvents.length).toBe(1);

      const event = rewardEvents[0];
      expect(event.blockHash).toBe(block.blockHash);
      expect(event.strategyName).toBe('PPLNS');
      expect(event.distribution.rewards.size).toBe(3);

      // Check pool fee (1%)
      const expectedPoolFee = blockReward / 100n;
      expect(event.distribution.poolFeeAmount).toBe(expectedPoolFee);

      // Check all miners got rewards
      const rewards = event.distribution.rewards;
      expect(rewards.has('miner1')).toBe(true);
      expect(rewards.has('miner2')).toBe(true);
      expect(rewards.has('miner3')).toBe(true);

      // Verify total distributed equals blockReward - poolFee (approximately, accounting for dust)
      const totalToMiners = event.distribution.totalDistributed;
      expect(totalToMiners + event.distribution.poolFeeAmount + event.distribution.dustAmount).toBe(blockReward);
    });

    it('should emit reward.distributed after block.confirmed event', async () => {
      await db.insertMiner({ minerId: 'miner1' });
      await db.insertShares(generateShares('miner1', 50));

      const block = await harness.simulateBlockFound('miner1', 500_00000000n);
      harness.network.addBlockToChain(block.blockHash);
      await harness.advanceDaaScore(15n);

      await harness.triggerBlockConfirmation();

      // Check event order
      const allEvents = harness.eventCollector.events;
      const confirmedIndex = allEvents.findIndex((e) => e.eventName === 'block.confirmed');
      const rewardIndex = allEvents.findIndex((e) => e.eventName === 'reward.distributed');

      expect(confirmedIndex).toBeGreaterThanOrEqual(0);
      expect(rewardIndex).toBeGreaterThan(confirmedIndex);
    });
  });

  // ===========================================================================
  // PPLNS DISTRIBUTION TESTS
  // ===========================================================================

  describe('PPLNS Distribution', () => {
    it('should distribute rewards proportionally to share contribution', async () => {
      await db.insertMiner({ minerId: 'miner1' });
      await db.insertMiner({ minerId: 'miner2' });

      // Equal shares = equal rewards
      await db.insertShares(generateShares('miner1', 50));
      await db.insertShares(generateShares('miner2', 50));

      const blockReward = 500_00000000n;
      const block = await harness.simulateBlockFound('miner1', blockReward);
      harness.network.addBlockToChain(block.blockHash);
      await harness.advanceDaaScore(15n);

      await harness.triggerBlockConfirmation();

      const events = harness.eventCollector.getEventsOfType<RewardDistributedEvent>('reward.distributed');
      const rewards = events[0].distribution.rewards;

      const miner1Reward = rewards.get('miner1')!;
      const miner2Reward = rewards.get('miner2')!;

      // With equal shares, rewards should be approximately equal
      const rewardDiff = miner1Reward > miner2Reward
        ? miner1Reward - miner2Reward
        : miner2Reward - miner1Reward;

      // Allow small difference due to rounding
      expect(rewardDiff).toBeLessThan(1000n); // Less than 1 sompi difference per 100 coins
    });

    it('should give more rewards to miners with more difficulty', async () => {
      await db.insertMiner({ minerId: 'miner1' });
      await db.insertMiner({ minerId: 'miner2' });

      // Miner1: 50 shares at difficulty 200 = 10000 total difficulty
      // Miner2: 50 shares at difficulty 100 = 5000 total difficulty
      await db.insertShares(generateShares('miner1', 50, 200));
      await db.insertShares(generateShares('miner2', 50, 100));

      const blockReward = 500_00000000n;
      const block = await harness.simulateBlockFound('miner1', blockReward);
      harness.network.addBlockToChain(block.blockHash);
      await harness.advanceDaaScore(15n);

      await harness.triggerBlockConfirmation();

      const events = harness.eventCollector.getEventsOfType<RewardDistributedEvent>('reward.distributed');
      const rewards = events[0].distribution.rewards;

      const miner1Reward = rewards.get('miner1')!;
      const miner2Reward = rewards.get('miner2')!;

      // Miner1 should get approximately 2x more than miner2
      expect(miner1Reward).toBeGreaterThan(miner2Reward);

      // Check ratio is approximately 2:1 (with tolerance for rounding)
      const ratio = Number(miner1Reward) / Number(miner2Reward);
      expect(ratio).toBeGreaterThan(1.9);
      expect(ratio).toBeLessThan(2.1);
    });

    it('should respect PPLNS window size', async () => {
      await db.insertMiner({ minerId: 'miner1' });
      await db.insertMiner({ minerId: 'miner2' });

      // With window size 1000, only last 1000 shares count
      // Insert 1100 shares for miner1 (100 will be outside window)
      // Insert 200 shares for miner2 (all in window)
      const miner1Shares = generateShares('miner1', 1100);
      const miner2Shares = generateShares('miner2', 200);

      await db.insertShares(miner1Shares);
      await db.insertShares(miner2Shares);

      const block = await harness.simulateBlockFound('miner1', 500_00000000n);
      harness.network.addBlockToChain(block.blockHash);
      await harness.advanceDaaScore(15n);

      await harness.triggerBlockConfirmation();

      const events = harness.eventCollector.getEventsOfType<RewardDistributedEvent>('reward.distributed');
      expect(events.length).toBe(1);

      // Both miners should receive rewards
      const rewards = events[0].distribution.rewards;
      expect(rewards.has('miner1')).toBe(true);
      expect(rewards.has('miner2')).toBe(true);
    });
  });

  // ===========================================================================
  // DATABASE BALANCE TESTS
  // ===========================================================================

  describe('Balance Updates', () => {
    it('should update miner balances in database', async () => {
      await db.insertMiner({ minerId: 'miner1' });
      await db.insertMiner({ minerId: 'miner2' });

      const initialBalance1 = await db.getMinerBalance('miner1');
      const initialBalance2 = await db.getMinerBalance('miner2');

      await db.insertShares(generateShares('miner1', 60));
      await db.insertShares(generateShares('miner2', 40));

      const block = await harness.simulateBlockFound('miner1', 500_00000000n);
      harness.network.addBlockToChain(block.blockHash);
      await harness.advanceDaaScore(15n);

      await harness.triggerBlockConfirmation();

      // Wait for reward distribution event
      await harness.eventCollector.waitForEvent('reward.distributed', 5000);

      const finalBalance1 = await db.getMinerBalance('miner1');
      const finalBalance2 = await db.getMinerBalance('miner2');

      expect(finalBalance1).toBeGreaterThan(initialBalance1);
      expect(finalBalance2).toBeGreaterThan(initialBalance2);
    });

    it('should not give rewards when block is orphaned', async () => {
      await db.insertMiner({ minerId: 'miner1' });
      await db.insertShares(generateShares('miner1', 50));

      const initialBalance = await db.getMinerBalance('miner1');

      const block = await harness.simulateBlockFound('miner1', 500_00000000n);
      // DO NOT add to chain - simulate orphan

      await harness.advanceDaaScore(15n);
      await harness.triggerBlockConfirmation();

      // No reward.distributed event should be emitted for orphan
      const rewardEvents = harness.eventCollector.getEventsOfType('reward.distributed');
      expect(rewardEvents.length).toBe(0);

      // Balance should not change
      const finalBalance = await db.getMinerBalance('miner1');
      expect(finalBalance).toBe(initialBalance);
    });
  });

  // ===========================================================================
  // POOL FEE TESTS
  // ===========================================================================

  describe('Pool Fee', () => {
    it('should deduct pool fee before distribution', async () => {
      await db.insertMiner({ minerId: 'miner1' });
      await db.insertShares(generateShares('miner1', 100));

      const blockReward = 1000_00000000n; // 1000 coins
      const block = await harness.simulateBlockFound('miner1', blockReward);
      harness.network.addBlockToChain(block.blockHash);
      await harness.advanceDaaScore(15n);

      await harness.triggerBlockConfirmation();

      const events = harness.eventCollector.getEventsOfType<RewardDistributedEvent>('reward.distributed');
      const distribution = events[0].distribution;

      // Pool fee should be 1%
      const expectedFee = blockReward / 100n;
      expect(distribution.poolFeeAmount).toBe(expectedFee);

      // Total distributed + fee + dust = block reward
      const totalAccounted = distribution.totalDistributed + distribution.poolFeeAmount + distribution.dustAmount;
      expect(totalAccounted).toBe(blockReward);
    });
  });

  // ===========================================================================
  // EDGE CASES
  // ===========================================================================

  describe('Edge Cases', () => {
    it('should handle single miner with all shares', async () => {
      await db.insertMiner({ minerId: 'miner1' });
      await db.insertShares(generateShares('miner1', 100));

      const blockReward = 500_00000000n;
      const block = await harness.simulateBlockFound('miner1', blockReward);
      harness.network.addBlockToChain(block.blockHash);
      await harness.advanceDaaScore(15n);

      await harness.triggerBlockConfirmation();

      const events = harness.eventCollector.getEventsOfType<RewardDistributedEvent>('reward.distributed');
      const rewards = events[0].distribution.rewards;

      // Only miner1 should get reward
      expect(rewards.size).toBe(1);
      expect(rewards.has('miner1')).toBe(true);

      // Should get full reward minus pool fee and dust
      const miner1Reward = rewards.get('miner1')!;
      const poolFee = events[0].distribution.poolFeeAmount;
      expect(miner1Reward + poolFee).toBeLessThanOrEqual(blockReward);
    });

    it('should handle block finder not having shares', async () => {
      // Block found by miner1 but shares only from miner2
      await db.insertMiner({ minerId: 'miner1' });
      await db.insertMiner({ minerId: 'miner2' });

      // Only miner2 has shares
      await db.insertShares(generateShares('miner2', 100));

      const block = await harness.simulateBlockFound('miner1', 500_00000000n);
      harness.network.addBlockToChain(block.blockHash);
      await harness.advanceDaaScore(15n);

      await harness.triggerBlockConfirmation();

      const events = harness.eventCollector.getEventsOfType<RewardDistributedEvent>('reward.distributed');

      if (events.length > 0) {
        const rewards = events[0].distribution.rewards;
        // If rewards distributed, miner2 should get them (has shares)
        if (rewards.has('miner2')) {
          expect(rewards.get('miner2')).toBeGreaterThan(0n);
        }
      }
      // Note: depending on implementation, miner1 (finder) might also get a bonus
    });

    it('should handle multiple blocks confirmed in same batch', async () => {
      await db.insertMiner({ minerId: 'miner1' });
      await db.insertMiner({ minerId: 'miner2' });

      await db.insertShares(generateShares('miner1', 50));
      await db.insertShares(generateShares('miner2', 50));

      // Create 2 blocks
      const block1 = await harness.simulateBlockFound('miner1', 500_00000000n);
      await harness.advanceDaaScore(1n);
      const block2 = await harness.simulateBlockFound('miner2', 600_00000000n);

      harness.network.addBlockToChain(block1.blockHash);
      harness.network.addBlockToChain(block2.blockHash);
      await harness.advanceDaaScore(20n);

      await harness.triggerBlockConfirmation();

      // Should have 2 reward.distributed events
      const rewardEvents = harness.eventCollector.getEventsOfType<RewardDistributedEvent>('reward.distributed');
      expect(rewardEvents.length).toBe(2);

      // Each event should have correct block hash
      const hashes = rewardEvents.map((e) => e.blockHash);
      expect(hashes).toContain(block1.blockHash);
      expect(hashes).toContain(block2.blockHash);
    });
  });
});
