/**
 * Full Pipeline Integration Tests
 *
 * Tests the complete mining pool lifecycle:
 * Block Found → Block Confirmation → Reward Distribution → Balance Updates
 *
 * Uses real Jobs and Services with MockNetworkAdapter.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { PoolTestHarness } from '../harness';
import { E2EDatabase, getDatabase, closeDatabase, type ShareInput } from '../setup';
import type { RewardDistributedEvent } from '../../../../src/features/rewards/domain/events/reward-distributed.event';
import type { BlockConfirmedEvent } from '../../../../src/features/blocks/domain/events/block-confirmed.event';

describe('Full Pipeline Integration', () => {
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
      poolFeePercent: 2, // 2% pool fee for easier calculation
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
  // COMPLETE CYCLE TESTS
  // ===========================================================================

  describe('Complete Cycle', () => {
    it('should complete full cycle: Block → Confirm → Reward → Balance', async () => {
      // =========================================================================
      // SETUP: Create miners with shares
      // =========================================================================
      await db.insertMiner({ minerId: 'miner1' });
      await db.insertMiner({ minerId: 'miner2' });

      const initialBalance1 = await db.getMinerBalance('miner1');
      const initialBalance2 = await db.getMinerBalance('miner2');

      expect(initialBalance1).toBe(0n);
      expect(initialBalance2).toBe(0n);

      // 60% shares for miner1, 40% for miner2
      await db.insertShares(generateShares('miner1', 60));
      await db.insertShares(generateShares('miner2', 40));

      // =========================================================================
      // STEP 1: Block Found
      // =========================================================================
      const blockReward = 1000_00000000n; // 1000 coins
      const block = await harness.simulateBlockFound('miner1', blockReward);

      // Verify block is PENDING in database
      let dbBlock = await db.getBlock(block.blockHash);
      expect(dbBlock).not.toBeNull();
      expect(dbBlock!.status).toBe('PENDING');
      expect(dbBlock!.miner_id).toBe('miner1');

      // =========================================================================
      // STEP 2: Block enters chain (simulated by mock)
      // =========================================================================
      harness.network.addBlockToChain(block.blockHash);

      // =========================================================================
      // STEP 3: Wait for maturity
      // =========================================================================
      await harness.advanceDaaScore(15n);

      // =========================================================================
      // STEP 4: Trigger confirmation job
      // =========================================================================
      const confirmResult = await harness.triggerBlockConfirmation();

      expect(confirmResult.confirmed).toBe(1);
      expect(confirmResult.orphaned).toBe(0);
      expect(confirmResult.errors).toBe(0);

      // =========================================================================
      // STEP 5: Verify block.confirmed event
      // =========================================================================
      const confirmedEvents = harness.eventCollector.getEventsOfType<BlockConfirmedEvent>('block.confirmed');
      expect(confirmedEvents.length).toBe(1);
      expect(confirmedEvents[0].blockHash).toBe(block.blockHash);

      // =========================================================================
      // STEP 6: Verify reward.distributed event
      // =========================================================================
      const rewardEvents = harness.eventCollector.getEventsOfType<RewardDistributedEvent>('reward.distributed');
      expect(rewardEvents.length).toBe(1);

      const rewardEvent = rewardEvents[0];
      expect(rewardEvent.blockHash).toBe(block.blockHash);
      expect(rewardEvent.strategyName).toBe('PPLNS');

      // Verify pool fee (2% = 20 coins)
      const expectedPoolFee = blockReward * 2n / 100n;
      expect(rewardEvent.distribution.poolFeeAmount).toBe(expectedPoolFee);

      // Verify distribution to miners
      const rewards = rewardEvent.distribution.rewards;
      expect(rewards.size).toBe(2);
      expect(rewards.has('miner1')).toBe(true);
      expect(rewards.has('miner2')).toBe(true);

      // =========================================================================
      // STEP 7: Verify database state
      // =========================================================================

      // Block should be CONFIRMED
      dbBlock = await db.getBlock(block.blockHash);
      expect(dbBlock!.status).toBe('CONFIRMED');
      expect(dbBlock!.confirmed_at).not.toBeNull();

      // Wait for reward distribution event
      await harness.eventCollector.waitForEvent('reward.distributed', 5000);

      // Miner balances should be updated
      const finalBalance1 = await db.getMinerBalance('miner1');
      const finalBalance2 = await db.getMinerBalance('miner2');

      expect(finalBalance1).toBeGreaterThan(initialBalance1);
      expect(finalBalance2).toBeGreaterThan(initialBalance2);

      // Miner1 should get ~60% of rewards (after pool fee)
      // Miner2 should get ~40% of rewards
      const totalMinerRewards = finalBalance1 + finalBalance2;
      const miner1Percentage = Number(finalBalance1 * 100n / totalMinerRewards);
      const miner2Percentage = Number(finalBalance2 * 100n / totalMinerRewards);

      // Allow 5% tolerance for rounding
      expect(miner1Percentage).toBeGreaterThan(55);
      expect(miner1Percentage).toBeLessThan(65);
      expect(miner2Percentage).toBeGreaterThan(35);
      expect(miner2Percentage).toBeLessThan(45);

      // =========================================================================
      // VERIFICATION SUMMARY
      // =========================================================================
      console.log('=== Full Pipeline Results ===');
      console.log(`Block Hash: ${block.blockHash}`);
      console.log(`Block Reward: ${blockReward.toString()} sompi`);
      console.log(`Pool Fee: ${expectedPoolFee.toString()} sompi`);
      console.log(`Miner1 Reward: ${finalBalance1.toString()} sompi (~${miner1Percentage}%)`);
      console.log(`Miner2 Reward: ${finalBalance2.toString()} sompi (~${miner2Percentage}%)`);
      console.log(`Events: block.confirmed (1), reward.distributed (1)`);
    });

    it('should handle orphan block correctly in full cycle', async () => {
      await db.insertMiner({ minerId: 'miner1' });
      await db.insertShares(generateShares('miner1', 50));

      const initialBalance = await db.getMinerBalance('miner1');

      // Simulate block found
      const block = await harness.simulateBlockFound('miner1', 500_00000000n);

      // Block is NOT added to chain (orphan scenario)

      await harness.advanceDaaScore(15n);
      const result = await harness.triggerBlockConfirmation();

      expect(result.confirmed).toBe(0);
      expect(result.orphaned).toBe(1);

      // Verify events
      const orphanedEvents = harness.eventCollector.getEventsOfType('block.orphaned');
      expect(orphanedEvents.length).toBe(1);

      const rewardEvents = harness.eventCollector.getEventsOfType('reward.distributed');
      expect(rewardEvents.length).toBe(0); // No rewards for orphan

      // Database state
      const dbBlock = await db.getBlock(block.blockHash);
      expect(dbBlock!.status).toBe('ORPHANED');

      // Balance unchanged
      const finalBalance = await db.getMinerBalance('miner1');
      expect(finalBalance).toBe(initialBalance);
    });
  });

  // ===========================================================================
  // MULTI-BLOCK SCENARIOS
  // ===========================================================================

  describe('Multi-Block Scenarios', () => {
    it('should handle multiple blocks from different miners', async () => {
      await db.insertMiner({ minerId: 'miner1' });
      await db.insertMiner({ minerId: 'miner2' });
      await db.insertMiner({ minerId: 'miner3' });

      // Each miner contributes equally
      await db.insertShares(generateShares('miner1', 34));
      await db.insertShares(generateShares('miner2', 33));
      await db.insertShares(generateShares('miner3', 33));

      // Each miner finds a block
      const block1 = await harness.simulateBlockFound('miner1', 300_00000000n);
      await harness.advanceDaaScore(2n);
      const block2 = await harness.simulateBlockFound('miner2', 400_00000000n);
      await harness.advanceDaaScore(2n);
      const block3 = await harness.simulateBlockFound('miner3', 500_00000000n);

      // All blocks are in chain
      harness.network.addBlockToChain(block1.blockHash);
      harness.network.addBlockToChain(block2.blockHash);
      harness.network.addBlockToChain(block3.blockHash);

      await harness.advanceDaaScore(20n);
      const result = await harness.triggerBlockConfirmation();

      expect(result.confirmed).toBe(3);
      expect(result.orphaned).toBe(0);

      // All blocks should be confirmed
      expect((await db.getBlock(block1.blockHash))!.status).toBe('CONFIRMED');
      expect((await db.getBlock(block2.blockHash))!.status).toBe('CONFIRMED');
      expect((await db.getBlock(block3.blockHash))!.status).toBe('CONFIRMED');

      // Should have 3 reward distribution events
      const rewardEvents = harness.eventCollector.getEventsOfType<RewardDistributedEvent>('reward.distributed');
      expect(rewardEvents.length).toBe(3);

      // All miners should have positive balances (events already processed above)
      const balance1 = await db.getMinerBalance('miner1');
      const balance2 = await db.getMinerBalance('miner2');
      const balance3 = await db.getMinerBalance('miner3');

      expect(balance1).toBeGreaterThan(0n);
      expect(balance2).toBeGreaterThan(0n);
      expect(balance3).toBeGreaterThan(0n);
    });

    it('should handle partial orphan scenario', async () => {
      await db.insertMiner({ minerId: 'miner1' });
      await db.insertMiner({ minerId: 'miner2' });

      await db.insertShares(generateShares('miner1', 50));
      await db.insertShares(generateShares('miner2', 50));

      // Miner1 finds 2 blocks, miner2 finds 1 block
      const block1 = await harness.simulateBlockFound('miner1', 300_00000000n);
      await harness.advanceDaaScore(1n);
      const block2 = await harness.simulateBlockFound('miner1', 400_00000000n);
      await harness.advanceDaaScore(1n);
      const block3 = await harness.simulateBlockFound('miner2', 500_00000000n);

      // Only block1 and block3 are in chain (block2 is orphan)
      harness.network.addBlockToChain(block1.blockHash);
      harness.network.addBlockToChain(block3.blockHash);
      // block2 is orphan

      await harness.advanceDaaScore(20n);
      const result = await harness.triggerBlockConfirmation();

      expect(result.confirmed).toBe(2);
      expect(result.orphaned).toBe(1);

      expect((await db.getBlock(block1.blockHash))!.status).toBe('CONFIRMED');
      expect((await db.getBlock(block2.blockHash))!.status).toBe('ORPHANED');
      expect((await db.getBlock(block3.blockHash))!.status).toBe('CONFIRMED');

      // 2 reward events (not 3)
      const rewardEvents = harness.eventCollector.getEventsOfType('reward.distributed');
      expect(rewardEvents.length).toBe(2);
    });
  });

  // ===========================================================================
  // STRESS TESTS
  // ===========================================================================

  describe('Stress Tests', () => {
    it('should handle large number of miners', async () => {
      const minerCount = 20;

      // Create miners
      for (let i = 0; i < minerCount; i++) {
        await db.insertMiner({ minerId: `miner${i}` });
        await db.insertShares(generateShares(`miner${i}`, 5));
      }

      const block = await harness.simulateBlockFound('miner0', 1000_00000000n);
      harness.network.addBlockToChain(block.blockHash);
      await harness.advanceDaaScore(15n);

      await harness.triggerBlockConfirmation();

      const rewardEvents = harness.eventCollector.getEventsOfType<RewardDistributedEvent>('reward.distributed');
      expect(rewardEvents.length).toBe(1);

      // All miners should receive rewards
      const rewards = rewardEvents[0].distribution.rewards;
      expect(rewards.size).toBe(minerCount);
    });

    it('should handle rapid block succession', async () => {
      await db.insertMiner({ minerId: 'miner1' });
      await db.insertShares(generateShares('miner1', 100));

      // Simulate 5 blocks found in quick succession
      const blocks = [];
      for (let i = 0; i < 5; i++) {
        const block = await harness.simulateBlockFound('miner1', 100_00000000n * BigInt(i + 1));
        harness.network.addBlockToChain(block.blockHash);
        blocks.push(block);
        await harness.advanceDaaScore(1n);
      }

      await harness.advanceDaaScore(20n);
      const result = await harness.triggerBlockConfirmation();

      expect(result.confirmed).toBe(5);
      expect(result.orphaned).toBe(0);

      // All blocks confirmed
      for (const block of blocks) {
        const dbBlock = await db.getBlock(block.blockHash);
        expect(dbBlock!.status).toBe('CONFIRMED');
      }
    });
  });

  // ===========================================================================
  // EVENT FLOW TESTS
  // ===========================================================================

  describe('Event Flow', () => {
    it('should emit events in correct order', async () => {
      await db.insertMiner({ minerId: 'miner1' });
      await db.insertShares(generateShares('miner1', 50));

      const block = await harness.simulateBlockFound('miner1', 500_00000000n);
      harness.network.addBlockToChain(block.blockHash);
      await harness.advanceDaaScore(15n);

      await harness.triggerBlockConfirmation();

      const allEvents = harness.eventCollector.events;

      // Find indices
      const confirmedIndex = allEvents.findIndex((e) => e.eventName === 'block.confirmed');
      const rewardIndex = allEvents.findIndex((e) => e.eventName === 'reward.distributed');

      // block.confirmed should come before reward.distributed
      expect(confirmedIndex).toBeGreaterThanOrEqual(0);
      expect(rewardIndex).toBeGreaterThan(confirmedIndex);
    });

    it('should collect all events with correct data', async () => {
      await db.insertMiner({ minerId: 'miner1' });
      await db.insertShares(generateShares('miner1', 50));

      const blockReward = 500_00000000n;
      const block = await harness.simulateBlockFound('miner1', blockReward);
      harness.network.addBlockToChain(block.blockHash);
      await harness.advanceDaaScore(15n);

      await harness.triggerBlockConfirmation();

      // Verify event collector summary
      const summary = harness.eventCollector.getSummary();
      expect(summary['block.confirmed']).toBe(1);
      expect(summary['reward.distributed']).toBe(1);

      // Verify helper methods
      expect(harness.eventCollector.hasEventOfType('block.confirmed')).toBe(true);
      expect(harness.eventCollector.hasEventOfType('reward.distributed')).toBe(true);
      expect(harness.eventCollector.hasEventOfType('block.orphaned')).toBe(false);

      expect(harness.eventCollector.countEventsOfType('block.confirmed')).toBe(1);

      const lastConfirmed = harness.eventCollector.getLastEventOfType<BlockConfirmedEvent>('block.confirmed');
      expect(lastConfirmed).not.toBeUndefined();
      expect(lastConfirmed!.blockHash).toBe(block.blockHash);
    });
  });

  // ===========================================================================
  // CONFIGURATION TESTS
  // ===========================================================================

  describe('Configuration', () => {
    it('should respect custom confirmation count', async () => {
      // Create harness with higher confirmation requirement
      await harness.cleanup();
      harness = await PoolTestHarness.create(db, {
        confirmationsRequired: 50, // High confirmation requirement
        poolFeePercent: 1,
      });

      await db.insertMiner({ minerId: 'miner1' });
      await db.insertShares(generateShares('miner1', 50));

      const block = await harness.simulateBlockFound('miner1', 500_00000000n);
      harness.network.addBlockToChain(block.blockHash);

      // Advance only 30 - not enough for 50 confirmations
      await harness.advanceDaaScore(30n);
      let result = await harness.triggerBlockConfirmation();
      expect(result.confirmed).toBe(0);

      // Now advance to 55 - should confirm
      await harness.advanceDaaScore(25n);
      result = await harness.triggerBlockConfirmation();
      expect(result.confirmed).toBe(1);
    });

    it('should apply correct pool fee percentage', async () => {
      // Create harness with 5% pool fee
      await harness.cleanup();
      harness = await PoolTestHarness.create(db, {
        confirmationsRequired: 10,
        poolFeePercent: 5, // 5% fee
      });

      await db.insertMiner({ minerId: 'miner1' });
      await db.insertShares(generateShares('miner1', 100));

      const blockReward = 1000_00000000n;
      const block = await harness.simulateBlockFound('miner1', blockReward);
      harness.network.addBlockToChain(block.blockHash);
      await harness.advanceDaaScore(15n);

      await harness.triggerBlockConfirmation();

      const events = harness.eventCollector.getEventsOfType<RewardDistributedEvent>('reward.distributed');
      const poolFee = events[0].distribution.poolFeeAmount;

      // 5% of 1000 = 50 coins
      const expectedFee = blockReward * 5n / 100n;
      expect(poolFee).toBe(expectedFee);
    });
  });
});
