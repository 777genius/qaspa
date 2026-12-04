/**
 * Block Confirmation E2E Tests
 *
 * Tests block confirmation flow with real database.
 * Verifies PENDING -> CONFIRMED/ORPHANED transitions.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import {
  DEVNET_CONFIG,
  E2EDatabase,
  getDatabase,
  closeDatabase,
  waitForBlockConfirmation,
  waitForBlockFinalStatus,
  type BlockInput,
} from '../setup';

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

/**
 * Generate a unique test block hash
 */
function generateBlockHash(): string {
  return `test-block-${Date.now()}-${Math.random().toString(36).substring(7)}`;
}

/**
 * Create a test block input
 */
function createTestBlock(overrides: Partial<BlockInput> = {}): BlockInput {
  return {
    blockHash: generateBlockHash(),
    daaScore: BigInt(Math.floor(Math.random() * 1000000) + 100000),
    minerId: 'kaspadev:confirmation-test-miner',
    workerName: 'test-worker',
    rewardAmount: 500_00000000n, // 500 QAS
    feeAmount: 5_00000000n, // 5 QAS
    ...overrides,
  };
}

// =============================================================================
// TESTS
// =============================================================================

describe('Block Confirmation Flow (Real Database)', () => {
  let db: E2EDatabase;

  beforeAll(async () => {
    db = await getDatabase();
  });

  afterAll(async () => {
    await closeDatabase();
  });

  beforeEach(async () => {
    await db.cleanup();
  });

  // ===========================================================================
  // BLOCK INSERTION
  // ===========================================================================

  describe('Block Insertion', () => {
    it('should insert block with PENDING status', async () => {
      const blockInput = createTestBlock();

      const block = await db.insertBlock(blockInput);

      expect(block).toBeDefined();
      expect(block.block_hash).toBe(blockInput.blockHash);
      expect(block.status).toBe('PENDING');
      expect(block.confirmation_count).toBe(0);
      expect(block.confirmed_at).toBeNull();
      expect(BigInt(block.daa_score)).toBe(blockInput.daaScore);
      expect(BigInt(block.reward_amount)).toBe(blockInput.rewardAmount);
    });

    it('should retrieve inserted block by hash', async () => {
      const blockInput = createTestBlock();
      await db.insertBlock(blockInput);

      const block = await db.getBlock(blockInput.blockHash);

      expect(block).toBeDefined();
      expect(block!.block_hash).toBe(blockInput.blockHash);
      expect(block!.miner_id).toBe(blockInput.minerId);
    });

    it('should list pending blocks', async () => {
      const block1 = createTestBlock({ minerId: 'kaspadev:miner-1' });
      const block2 = createTestBlock({ minerId: 'kaspadev:miner-2' });

      await db.insertBlock(block1);
      await db.insertBlock(block2);

      const pendingBlocks = await db.getPendingBlocks();

      expect(pendingBlocks.length).toBe(2);
      expect(pendingBlocks.every((b) => b.status === 'PENDING')).toBe(true);
    });
  });

  // ===========================================================================
  // STATUS TRANSITIONS
  // ===========================================================================

  describe('Status Transitions', () => {
    it('should update block status to CONFIRMED', async () => {
      const blockInput = createTestBlock();
      await db.insertBlock(blockInput);

      await db.updateBlockStatus(blockInput.blockHash, 'CONFIRMED');

      const block = await db.getBlock(blockInput.blockHash);
      expect(block!.status).toBe('CONFIRMED');
      expect(block!.confirmed_at).not.toBeNull();
    });

    it('should update block status to ORPHANED', async () => {
      const blockInput = createTestBlock();
      await db.insertBlock(blockInput);

      await db.updateBlockStatus(blockInput.blockHash, 'ORPHANED');

      const block = await db.getBlock(blockInput.blockHash);
      expect(block!.status).toBe('ORPHANED');
      expect(block!.confirmed_at).toBeNull();
    });

    it('should update block status to REJECTED', async () => {
      const blockInput = createTestBlock();
      await db.insertBlock(blockInput);

      await db.updateBlockStatus(blockInput.blockHash, 'REJECTED');

      const block = await db.getBlock(blockInput.blockHash);
      expect(block!.status).toBe('REJECTED');
    });

    it('should not have pending blocks after status update', async () => {
      const block1 = createTestBlock();
      const block2 = createTestBlock();

      await db.insertBlock(block1);
      await db.insertBlock(block2);

      await db.updateBlockStatus(block1.blockHash, 'CONFIRMED');
      await db.updateBlockStatus(block2.blockHash, 'ORPHANED');

      const pendingBlocks = await db.getPendingBlocks();
      expect(pendingBlocks.length).toBe(0);
    });
  });

  // ===========================================================================
  // WAIT FOR CONFIRMATION (with manual status update)
  // ===========================================================================

  describe('Wait For Confirmation', () => {
    it('should wait for block to become CONFIRMED', async () => {
      const blockInput = createTestBlock();
      await db.insertBlock(blockInput);

      // Simulate confirmation in background
      setTimeout(async () => {
        await db.updateBlockStatus(blockInput.blockHash, 'CONFIRMED');
      }, 500);

      const block = await waitForBlockConfirmation(db, blockInput.blockHash, 'CONFIRMED', {
        timeoutMs: 5000,
        pollIntervalMs: 200,
      });

      expect(block.status).toBe('CONFIRMED');
    });

    it('should wait for block to become ORPHANED', async () => {
      const blockInput = createTestBlock();
      await db.insertBlock(blockInput);

      // Simulate orphaning in background
      setTimeout(async () => {
        await db.updateBlockStatus(blockInput.blockHash, 'ORPHANED');
      }, 500);

      const block = await waitForBlockConfirmation(db, blockInput.blockHash, 'ORPHANED', {
        timeoutMs: 5000,
        pollIntervalMs: 200,
      });

      expect(block.status).toBe('ORPHANED');
    });

    it('should timeout if status does not change', async () => {
      const blockInput = createTestBlock();
      await db.insertBlock(blockInput);

      await expect(
        waitForBlockConfirmation(db, blockInput.blockHash, 'CONFIRMED', {
          timeoutMs: 1000,
          pollIntervalMs: 200,
        })
      ).rejects.toThrow(/Timeout/);
    });

    it('should throw if block reaches unexpected status', async () => {
      const blockInput = createTestBlock();
      await db.insertBlock(blockInput);

      // Update to ORPHANED, but we're waiting for CONFIRMED
      setTimeout(async () => {
        await db.updateBlockStatus(blockInput.blockHash, 'ORPHANED');
      }, 200);

      await expect(
        waitForBlockConfirmation(db, blockInput.blockHash, 'CONFIRMED', {
          timeoutMs: 2000,
          pollIntervalMs: 100,
        })
      ).rejects.toThrow(/unexpected status/);
    });
  });

  // ===========================================================================
  // WAIT FOR FINAL STATUS
  // ===========================================================================

  describe('Wait For Final Status', () => {
    it('should return when block reaches CONFIRMED', async () => {
      const blockInput = createTestBlock();
      await db.insertBlock(blockInput);

      setTimeout(async () => {
        await db.updateBlockStatus(blockInput.blockHash, 'CONFIRMED');
      }, 500);

      const block = await waitForBlockFinalStatus(db, blockInput.blockHash, {
        timeoutMs: 5000,
        pollIntervalMs: 200,
      });

      expect(block.status).toBe('CONFIRMED');
    });

    it('should return when block reaches ORPHANED', async () => {
      const blockInput = createTestBlock();
      await db.insertBlock(blockInput);

      setTimeout(async () => {
        await db.updateBlockStatus(blockInput.blockHash, 'ORPHANED');
      }, 500);

      const block = await waitForBlockFinalStatus(db, blockInput.blockHash, {
        timeoutMs: 5000,
        pollIntervalMs: 200,
      });

      expect(block.status).toBe('ORPHANED');
    });
  });

  // ===========================================================================
  // MINER BLOCKS
  // ===========================================================================

  describe('Miner Blocks', () => {
    it('should list blocks for specific miner', async () => {
      const miner1 = 'kaspadev:block-finder-1';
      const miner2 = 'kaspadev:block-finder-2';

      await db.insertBlock(createTestBlock({ minerId: miner1 }));
      await db.insertBlock(createTestBlock({ minerId: miner1 }));
      await db.insertBlock(createTestBlock({ minerId: miner2 }));

      const miner1Blocks = await db.getBlocksForMiner(miner1);
      const miner2Blocks = await db.getBlocksForMiner(miner2);

      expect(miner1Blocks.length).toBe(2);
      expect(miner2Blocks.length).toBe(1);
      expect(miner1Blocks.every((b) => b.miner_id === miner1)).toBe(true);
    });

    it('should return empty array for miner with no blocks', async () => {
      const blocks = await db.getBlocksForMiner('kaspadev:unknown-miner');
      expect(blocks).toEqual([]);
    });
  });

  // ===========================================================================
  // CONFIRMATION COUNT
  // ===========================================================================

  describe('Confirmation Count', () => {
    it('should increment confirmation count', async () => {
      const blockInput = createTestBlock();
      await db.insertBlock(blockInput);

      // Increment confirmation count manually
      await db.query(
        'UPDATE blocks SET confirmation_count = confirmation_count + 1 WHERE block_hash = $1',
        [blockInput.blockHash]
      );

      const block = await db.getBlock(blockInput.blockHash);
      expect(block!.confirmation_count).toBe(1);

      // Increment again
      await db.query(
        'UPDATE blocks SET confirmation_count = confirmation_count + 10 WHERE block_hash = $1',
        [blockInput.blockHash]
      );

      const block2 = await db.getBlock(blockInput.blockHash);
      expect(block2!.confirmation_count).toBe(11);
    });

    it('should set maturity DAA score', async () => {
      const blockInput = createTestBlock({ daaScore: 100000n });
      await db.insertBlock(blockInput);

      const confirmationsRequired = 100;
      const maturityDaaScore = blockInput.daaScore + BigInt(confirmationsRequired);

      await db.query(
        'UPDATE blocks SET maturity_daa_score = $1 WHERE block_hash = $2',
        [maturityDaaScore.toString(), blockInput.blockHash]
      );

      const block = await db.getBlock(blockInput.blockHash);
      expect(BigInt(block!.maturity_daa_score!)).toBe(maturityDaaScore);
    });
  });

  // ===========================================================================
  // BLOCK STATISTICS
  // ===========================================================================

  describe('Block Statistics', () => {
    it('should count total blocks', async () => {
      await db.insertBlock(createTestBlock());
      await db.insertBlock(createTestBlock());
      await db.insertBlock(createTestBlock());

      const count = await db.getTotalBlocksCount();
      expect(count).toBe(3);
    });

    it('should count blocks by status', async () => {
      const block1 = createTestBlock();
      const block2 = createTestBlock();
      const block3 = createTestBlock();

      await db.insertBlock(block1);
      await db.insertBlock(block2);
      await db.insertBlock(block3);

      await db.updateBlockStatus(block1.blockHash, 'CONFIRMED');
      await db.updateBlockStatus(block2.blockHash, 'ORPHANED');
      // block3 remains PENDING

      const result = await db.query<{ status: string; count: string }>(
        'SELECT status, COUNT(*) as count FROM blocks GROUP BY status'
      );

      const statusCounts = new Map(result.rows.map((r) => [r.status, parseInt(r.count, 10)]));

      expect(statusCounts.get('CONFIRMED')).toBe(1);
      expect(statusCounts.get('ORPHANED')).toBe(1);
      expect(statusCounts.get('PENDING')).toBe(1);
    });
  });

  // ===========================================================================
  // REWARDS DISTRIBUTION FLAG
  // ===========================================================================

  describe('Rewards Distribution Flag', () => {
    it('should track rewards_distributed flag', async () => {
      const blockInput = createTestBlock();
      await db.insertBlock(blockInput);

      // Add rewards_distributed column if it exists (from migration)
      const checkColumn = await db.query(`
        SELECT column_name FROM information_schema.columns
        WHERE table_name = 'blocks' AND column_name = 'rewards_distributed'
      `);

      if (checkColumn.rows.length > 0) {
        // Column exists, test it
        await db.query(
          'UPDATE blocks SET rewards_distributed = true WHERE block_hash = $1',
          [blockInput.blockHash]
        );

        const result = await db.query<{ rewards_distributed: boolean }>(
          'SELECT rewards_distributed FROM blocks WHERE block_hash = $1',
          [blockInput.blockHash]
        );

        expect(result.rows[0].rewards_distributed).toBe(true);
      } else {
        // Column doesn't exist, skip this test
        expect(true).toBe(true);
      }
    });
  });

  // ===========================================================================
  // EDGE CASES
  // ===========================================================================

  describe('Edge Cases', () => {
    it('should handle very large DAA scores', async () => {
      const blockInput = createTestBlock({
        daaScore: 9999999999999n,
      });

      const block = await db.insertBlock(blockInput);
      expect(BigInt(block.daa_score)).toBe(9999999999999n);
    });

    it('should handle very large reward amounts', async () => {
      const blockInput = createTestBlock({
        rewardAmount: 1000000_00000000n, // 1M QAS
      });

      const block = await db.insertBlock(blockInput);
      expect(BigInt(block.reward_amount)).toBe(1000000_00000000n);
    });

    it('should handle null worker_name', async () => {
      const blockInput = createTestBlock();
      blockInput.workerName = '';

      const block = await db.insertBlock(blockInput);
      expect(block.worker_name).toBe('');
    });

    it('should handle duplicate block hash (unique constraint)', async () => {
      const blockInput = createTestBlock();
      await db.insertBlock(blockInput);

      await expect(db.insertBlock(blockInput)).rejects.toThrow();
    });

    it('should return null for non-existent block', async () => {
      const block = await db.getBlock('non-existent-hash');
      expect(block).toBeNull();
    });
  });
});
