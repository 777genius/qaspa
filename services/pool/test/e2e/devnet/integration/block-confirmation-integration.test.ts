/**
 * Block Confirmation Integration Tests
 *
 * Tests the real BlockConfirmationService and BlockConfirmationJob
 * with MockNetworkAdapter to verify the complete confirmation flow.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { PoolTestHarness } from '../harness';
import { E2EDatabase, getDatabase, closeDatabase } from '../setup';
import type { BlockConfirmedEvent } from '../../../../src/features/blocks/domain/events/block-confirmed.event';

describe('Block Confirmation Integration', () => {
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
      batchSize: 50,
    });
  });

  afterEach(async () => {
    await harness.cleanup();
  });

  // ===========================================================================
  // BLOCK CONFIRMATION TESTS
  // ===========================================================================

  describe('Block Confirmation', () => {
    it('should confirm block when mature and in chain', async () => {
      // 1. Insert miner
      await db.insertMiner({ minerId: 'miner1' });

      // 2. Simulate block found (inserts PENDING block)
      const blockResult = await harness.simulateBlockFound('miner1', 500_00000000n);

      // 3. Add block to mock chain
      harness.network.addBlockToChain(blockResult.blockHash);

      // 4. Advance DAA score past maturity (confirmationsRequired = 10)
      await harness.advanceDaaScore(15n);

      // 5. Trigger confirmation job
      const result = await harness.triggerBlockConfirmation();

      // 6. Verify result
      expect(result.confirmed).toBe(1);
      expect(result.orphaned).toBe(0);
      expect(result.errors).toBe(0);

      // 7. Verify block status in database
      const dbBlock = await db.getBlock(blockResult.blockHash);
      expect(dbBlock).not.toBeNull();
      expect(dbBlock!.status).toBe('CONFIRMED');
      expect(dbBlock!.confirmed_at).not.toBeNull();

      // 8. Verify BlockConfirmedEvent was emitted
      const confirmedEvents = harness.eventCollector.getEventsOfType<BlockConfirmedEvent>('block.confirmed');
      expect(confirmedEvents.length).toBe(1);
      expect(confirmedEvents[0].blockHash).toBe(blockResult.blockHash);
    });

    it('should not confirm block that is not mature yet', async () => {
      await db.insertMiner({ minerId: 'miner1' });
      const blockResult = await harness.simulateBlockFound('miner1', 500_00000000n);

      harness.network.addBlockToChain(blockResult.blockHash);

      // Advance DAA score but not enough for maturity
      await harness.advanceDaaScore(5n);

      const result = await harness.triggerBlockConfirmation();

      // Block should not be processed yet
      expect(result.confirmed).toBe(0);

      const dbBlock = await db.getBlock(blockResult.blockHash);
      expect(dbBlock!.status).toBe('PENDING');

      const events = harness.eventCollector.getEventsOfType('block.confirmed');
      expect(events.length).toBe(0);
    });

    it('should confirm multiple blocks in one batch', async () => {
      await db.insertMiner({ minerId: 'miner1' });
      await db.insertMiner({ minerId: 'miner2' });

      // Create 3 blocks
      const block1 = await harness.simulateBlockFound('miner1', 500_00000000n);
      await harness.advanceDaaScore(1n);
      const block2 = await harness.simulateBlockFound('miner2', 500_00000000n);
      await harness.advanceDaaScore(1n);
      const block3 = await harness.simulateBlockFound('miner1', 500_00000000n);

      // Add all to chain
      harness.network.addBlockToChain(block1.blockHash);
      harness.network.addBlockToChain(block2.blockHash);
      harness.network.addBlockToChain(block3.blockHash);

      // Advance past maturity for all
      await harness.advanceDaaScore(20n);

      const result = await harness.triggerBlockConfirmation();

      expect(result.confirmed).toBe(3);
      expect(result.orphaned).toBe(0);

      // Verify all confirmed
      const dbBlock1 = await db.getBlock(block1.blockHash);
      const dbBlock2 = await db.getBlock(block2.blockHash);
      const dbBlock3 = await db.getBlock(block3.blockHash);

      expect(dbBlock1!.status).toBe('CONFIRMED');
      expect(dbBlock2!.status).toBe('CONFIRMED');
      expect(dbBlock3!.status).toBe('CONFIRMED');

      // Verify events
      const events = harness.eventCollector.getEventsOfType('block.confirmed');
      expect(events.length).toBe(3);
    });
  });

  // ===========================================================================
  // ORPHAN DETECTION TESTS
  // ===========================================================================

  describe('Orphan Detection', () => {
    it('should orphan block not in selected chain', async () => {
      await db.insertMiner({ minerId: 'miner1' });
      const blockResult = await harness.simulateBlockFound('miner1', 500_00000000n);

      // DO NOT add block to chain (simulates orphan)

      await harness.advanceDaaScore(15n);
      const result = await harness.triggerBlockConfirmation();

      expect(result.confirmed).toBe(0);
      expect(result.orphaned).toBe(1);

      const dbBlock = await db.getBlock(blockResult.blockHash);
      expect(dbBlock!.status).toBe('ORPHANED');

      const orphanedEvents = harness.eventCollector.getEventsOfType('block.orphaned');
      expect(orphanedEvents.length).toBe(1);
    });

    it('should orphan block marked as not found', async () => {
      await db.insertMiner({ minerId: 'miner1' });
      const blockResult = await harness.simulateBlockFound('miner1', 500_00000000n);

      // Mark block as not found (returns null from isBlockInChain)
      harness.network.markBlockNotFound(blockResult.blockHash);

      await harness.advanceDaaScore(15n);
      const result = await harness.triggerBlockConfirmation();

      expect(result.orphaned).toBe(1);

      const dbBlock = await db.getBlock(blockResult.blockHash);
      expect(dbBlock!.status).toBe('ORPHANED');
    });

    it('should handle mixed confirmed and orphaned blocks', async () => {
      await db.insertMiner({ minerId: 'miner1' });
      await db.insertMiner({ minerId: 'miner2' });

      const block1 = await harness.simulateBlockFound('miner1', 500_00000000n);
      await harness.advanceDaaScore(1n);
      const block2 = await harness.simulateBlockFound('miner2', 500_00000000n);
      await harness.advanceDaaScore(1n);
      const block3 = await harness.simulateBlockFound('miner1', 500_00000000n);

      // Only add block1 and block3 to chain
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
    });
  });

  // ===========================================================================
  // EDGE CASES
  // ===========================================================================

  describe('Edge Cases', () => {
    it('should handle no pending blocks', async () => {
      const result = await harness.triggerBlockConfirmation();

      expect(result.confirmed).toBe(0);
      expect(result.orphaned).toBe(0);
      expect(result.errors).toBe(0);
    });

    it('should handle block at exact maturity threshold', async () => {
      await db.insertMiner({ minerId: 'miner1' });

      const initialDaaScore = harness.getCurrentDaaScore();
      const blockResult = await harness.simulateBlockFound('miner1', 500_00000000n, {
        daaScore: initialDaaScore,
      });

      harness.network.addBlockToChain(blockResult.blockHash);

      // Advance exactly to maturity threshold (10 confirmations)
      await harness.advanceDaaScore(10n);

      const result = await harness.triggerBlockConfirmation();

      expect(result.confirmed).toBe(1);
    });

    it('should process blocks in order by found_at', async () => {
      await db.insertMiner({ minerId: 'miner1' });

      // Create blocks at specific DAA scores
      const daaBase = harness.getCurrentDaaScore();

      const block1 = await harness.simulateBlockFound('miner1', 100_00000000n, {
        daaScore: daaBase,
      });
      const block2 = await harness.simulateBlockFound('miner1', 200_00000000n, {
        daaScore: daaBase + 1n,
      });
      const block3 = await harness.simulateBlockFound('miner1', 300_00000000n, {
        daaScore: daaBase + 2n,
      });

      harness.network.addBlockToChain(block1.blockHash);
      harness.network.addBlockToChain(block2.blockHash);
      harness.network.addBlockToChain(block3.blockHash);

      await harness.advanceDaaScore(20n);
      await harness.triggerBlockConfirmation();

      // Verify all confirmed
      const confirmedEvents = harness.eventCollector.getEventsOfType<BlockConfirmedEvent>('block.confirmed');
      expect(confirmedEvents.length).toBe(3);

      // Verify order (oldest first)
      expect(confirmedEvents[0].blockHash).toBe(block1.blockHash);
      expect(confirmedEvents[1].blockHash).toBe(block2.blockHash);
      expect(confirmedEvents[2].blockHash).toBe(block3.blockHash);
    });

    it('should update confirmation count correctly', async () => {
      await db.insertMiner({ minerId: 'miner1' });

      const daaBase = harness.getCurrentDaaScore();
      const blockResult = await harness.simulateBlockFound('miner1', 500_00000000n, {
        daaScore: daaBase,
      });

      harness.network.addBlockToChain(blockResult.blockHash);

      // Set DAA score to give exactly 15 confirmations
      harness.network.setCurrentDaaScore(daaBase + 15n);

      await harness.triggerBlockConfirmation();

      const dbBlock = await db.getBlock(blockResult.blockHash);
      expect(dbBlock!.confirmation_count).toBeGreaterThanOrEqual(10);
    });
  });

  // ===========================================================================
  // IDEMPOTENCY TESTS
  // ===========================================================================

  describe('Idempotency', () => {
    it('should not reprocess already confirmed blocks', async () => {
      await db.insertMiner({ minerId: 'miner1' });
      const blockResult = await harness.simulateBlockFound('miner1', 500_00000000n);

      harness.network.addBlockToChain(blockResult.blockHash);
      await harness.advanceDaaScore(15n);

      // First confirmation
      const result1 = await harness.triggerBlockConfirmation();
      expect(result1.confirmed).toBe(1);

      harness.clearEvents();

      // Second confirmation attempt
      const result2 = await harness.triggerBlockConfirmation();
      expect(result2.confirmed).toBe(0);

      // No new events should be emitted
      const events = harness.eventCollector.getEventsOfType('block.confirmed');
      expect(events.length).toBe(0);
    });

    it('should not reprocess already orphaned blocks', async () => {
      await db.insertMiner({ minerId: 'miner1' });
      const blockResult = await harness.simulateBlockFound('miner1', 500_00000000n);

      // Block not in chain = orphan
      await harness.advanceDaaScore(15n);

      const result1 = await harness.triggerBlockConfirmation();
      expect(result1.orphaned).toBe(1);

      harness.clearEvents();

      // Second attempt
      const result2 = await harness.triggerBlockConfirmation();
      expect(result2.orphaned).toBe(0);
    });
  });
});
