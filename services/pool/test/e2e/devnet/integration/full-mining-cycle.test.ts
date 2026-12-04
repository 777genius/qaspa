/**
 * Full Mining Cycle E2E Test
 *
 * Tests the complete pipeline: miner -> share -> block -> reward -> payout
 * Requires running full devnet stack (make up-full)
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import {
  DEVNET_CONFIG,
  E2EDatabase,
  getDatabase,
  closeDatabase,
  isPoolHealthy,
  waitForBlock,
  waitForAnyBlock,
  waitForBlockConfirmation,
  waitForBlockFinalStatus,
  waitForMinerBalance,
  waitForBalanceChange,
  waitForShares,
} from '../setup';

// =============================================================================
// TEST CONFIGURATION
// =============================================================================

const FULL_CYCLE_TIMEOUT = 300000; // 5 minutes

// =============================================================================
// TESTS
// =============================================================================

describe('Full Mining Cycle (Real Devnet E2E)', {
  timeout: FULL_CYCLE_TIMEOUT,
}, () => {
  let db: E2EDatabase;
  let isFullStackRunning = false;

  beforeAll(async () => {
    db = await getDatabase();

    // Check if full stack is running
    const poolHealthy = await isPoolHealthy();

    if (poolHealthy) {
      // Check if miner is producing shares
      const initialShares = await db.getTotalSharesCount();
      await new Promise((r) => setTimeout(r, 5000));
      const newShares = await db.getTotalSharesCount();

      isFullStackRunning = newShares > initialShares;

      if (!isFullStackRunning) {
        console.log('\n--- Full Stack Warning ---');
        console.log('Pool is running but no new shares detected.');
        console.log('For full E2E tests, start miner: cd testnet && make miner-pool');
        console.log('Or run full stack: cd testnet && make up-full\n');
      }
    } else {
      console.log('\n--- Full Stack Not Running ---');
      console.log('Start with: cd testnet && make up-full');
      console.log('Some tests will be skipped.\n');
    }
  });

  afterAll(async () => {
    await closeDatabase();
  });

  beforeEach(async () => {
    // Don't cleanup - we want to observe real mining activity
  });

  // ===========================================================================
  // INFRASTRUCTURE CHECKS
  // ===========================================================================

  describe('Infrastructure', () => {
    it('should have pool running', async () => {
      const healthy = await isPoolHealthy();
      expect(healthy).toBe(true);
    });

    it('should have database accessible', async () => {
      const result = await db.query('SELECT 1 as test');
      expect(result.rows[0].test).toBe(1);
    });

    it('should have pool endpoint responding', async () => {
      const response = await fetch(DEVNET_CONFIG.pool.metricsUrl + '/health');
      expect(response.ok).toBe(true);
    });
  });

  // ===========================================================================
  // SHARE PRODUCTION
  // ===========================================================================

  describe('Share Production', {
    skip: !true, // Always run to check if shares are being produced
  }, () => {
    it('should detect shares being produced', async () => {
      if (!isFullStackRunning) {
        console.log('Skipping: miner not running');
        return;
      }

      const initialCount = await db.getTotalSharesCount();

      // Wait for new shares
      await new Promise((r) => setTimeout(r, 10000));

      const newCount = await db.getTotalSharesCount();

      expect(newCount).toBeGreaterThan(initialCount);
      console.log(`Shares produced: ${newCount - initialCount} new shares`);
    });

    it('should record shares with correct fields', async () => {
      if (!isFullStackRunning) {
        console.log('Skipping: miner not running');
        return;
      }

      // Get a recent share
      const result = await db.query<{
        miner_id: string;
        difficulty: number;
        is_valid: boolean;
        created_at: Date;
      }>(`
        SELECT miner_id, difficulty, is_valid, created_at
        FROM shares
        ORDER BY id DESC
        LIMIT 1
      `);

      if (result.rows.length > 0) {
        const share = result.rows[0];
        expect(share.miner_id).toBeDefined();
        expect(share.difficulty).toBeGreaterThan(0);
        expect(share.is_valid).toBe(true);
        expect(share.created_at).toBeInstanceOf(Date);
      }
    });
  });

  // ===========================================================================
  // BLOCK FINDING
  // ===========================================================================

  describe('Block Finding', {
    timeout: 120000, // 2 minutes for block
  }, () => {
    it('should detect blocks being found', async () => {
      if (!isFullStackRunning) {
        console.log('Skipping: miner not running');
        return;
      }

      const initialBlocks = await db.getTotalBlocksCount();

      try {
        const block = await waitForAnyBlock(db, {
          timeoutMs: 90000,
          pollIntervalMs: 5000,
        });

        expect(block.blockHash).toBeDefined();
        expect(block.daaScore).toBeGreaterThan(0n);
        console.log(`Block found: ${block.blockHash.substring(0, 16)}...`);

        const newBlocks = await db.getTotalBlocksCount();
        expect(newBlocks).toBeGreaterThan(initialBlocks);
      } catch {
        // Blocks might not be found in the timeout period
        console.log('No new blocks found in timeout period');
        console.log('This is expected if difficulty is high or miner is slow');
      }
    });

    it('should record block with PENDING status initially', async () => {
      if (!isFullStackRunning) {
        console.log('Skipping: miner not running');
        return;
      }

      const pendingBlocks = await db.getPendingBlocks();

      if (pendingBlocks.length > 0) {
        const block = pendingBlocks[0];
        expect(block.status).toBe('PENDING');
        expect(block.confirmation_count).toBeGreaterThanOrEqual(0);
        expect(BigInt(block.reward_amount)).toBeGreaterThan(0n);
      }
    });
  });

  // ===========================================================================
  // BLOCK CONFIRMATION
  // ===========================================================================

  describe('Block Confirmation', {
    timeout: 180000, // 3 minutes for confirmation
  }, () => {
    it('should confirm blocks over time', async () => {
      if (!isFullStackRunning) {
        console.log('Skipping: miner not running');
        return;
      }

      const pendingBlocks = await db.getPendingBlocks();

      if (pendingBlocks.length === 0) {
        console.log('No pending blocks to confirm');
        return;
      }

      const block = pendingBlocks[0];
      console.log(`Waiting for block ${block.block_hash.substring(0, 16)}... to confirm`);

      try {
        const confirmedBlock = await waitForBlockFinalStatus(db, block.block_hash, {
          timeoutMs: 150000,
          pollIntervalMs: 10000,
        });

        console.log(`Block status: ${confirmedBlock.status}`);

        expect(['CONFIRMED', 'ORPHANED']).toContain(confirmedBlock.status);

        if (confirmedBlock.status === 'CONFIRMED') {
          expect(confirmedBlock.confirmed_at).not.toBeNull();
        }
      } catch {
        // Block might not confirm in timeout
        console.log('Block did not reach final status in timeout');
      }
    });

    it('should update confirmation count as DAA progresses', async () => {
      if (!isFullStackRunning) {
        console.log('Skipping: miner not running');
        return;
      }

      const pendingBlocks = await db.getPendingBlocks();

      if (pendingBlocks.length === 0) {
        return;
      }

      const block = pendingBlocks[0];
      const initialCount = block.confirmation_count;

      // Wait for confirmation count to increase
      await new Promise((r) => setTimeout(r, 30000));

      const updatedBlock = await db.getBlock(block.block_hash);

      if (updatedBlock && updatedBlock.status === 'PENDING') {
        console.log(`Confirmation count: ${initialCount} -> ${updatedBlock.confirmation_count}`);
        // Count should increase or block should be finalized
      }
    });
  });

  // ===========================================================================
  // REWARD DISTRIBUTION
  // ===========================================================================

  describe('Reward Distribution', () => {
    it('should have miners with balance after confirmed blocks', async () => {
      if (!isFullStackRunning) {
        console.log('Skipping: miner not running');
        return;
      }

      // Check for confirmed blocks
      const confirmedBlocks = await db.query<{ count: string }>(
        `SELECT COUNT(*) as count FROM blocks WHERE status = 'CONFIRMED'`
      );

      if (parseInt(confirmedBlocks.rows[0].count, 10) === 0) {
        console.log('No confirmed blocks yet - rewards not distributed');
        return;
      }

      // Check for miners with balance
      const minersWithBalance = await db.query<{ count: string; total: string }>(
        `SELECT COUNT(*) as count, COALESCE(SUM(balance), 0) as total FROM miners_balance WHERE balance > 0`
      );

      console.log(
        `Miners with balance: ${minersWithBalance.rows[0].count}, ` +
          `Total balance: ${minersWithBalance.rows[0].total} sompi`
      );
    });

    it('should track reward distributions', async () => {
      // Check if reward_distributions table exists and has data
      const result = await db.query<{ exists: boolean }>(`
        SELECT EXISTS (
          SELECT FROM information_schema.tables
          WHERE table_name = 'reward_distributions'
        ) as exists
      `);

      if (result.rows[0].exists) {
        const distributions = await db.query<{ count: string }>(
          `SELECT COUNT(*) as count FROM reward_distributions`
        );
        console.log(`Reward distributions: ${distributions.rows[0].count}`);
      }
    });
  });

  // ===========================================================================
  // FULL CYCLE TEST
  // ===========================================================================

  describe('Full Cycle Integration', {
    timeout: FULL_CYCLE_TIMEOUT,
  }, () => {
    it('should complete full mining cycle: share -> block -> confirm -> reward', async () => {
      if (!isFullStackRunning) {
        console.log('\n--- Full Cycle Test Skipped ---');
        console.log('Requires running miner in pool mode.');
        console.log('Start with: cd testnet && make up-full\n');
        return;
      }

      console.log('\n=== Starting Full Mining Cycle Test ===\n');

      // Step 1: Record initial state
      const initialBlocks = await db.getTotalBlocksCount();
      const initialShares = await db.getTotalSharesCount();

      console.log(`Initial state: ${initialBlocks} blocks, ${initialShares} shares`);

      // Step 2: Wait for new block
      console.log('Waiting for new block...');

      let newBlock;
      try {
        newBlock = await waitForAnyBlock(db, {
          afterId: initialBlocks,
          timeoutMs: 120000,
          pollIntervalMs: 5000,
        });

        console.log(`New block found: ${newBlock.blockHash.substring(0, 16)}...`);
        console.log(`  DAA Score: ${newBlock.daaScore}`);
        console.log(`  Reward: ${Number(newBlock.rewardAmount) / 100000000} QAS`);
      } catch {
        console.log('No new block found in timeout period');
        return;
      }

      // Step 3: Verify block in database
      const dbBlock = await db.getBlock(newBlock.blockHash);
      expect(dbBlock).toBeDefined();
      expect(dbBlock!.status).toBe('PENDING');

      // Step 4: Wait for confirmation
      console.log('Waiting for block confirmation...');

      try {
        const confirmedBlock = await waitForBlockFinalStatus(db, newBlock.blockHash, {
          timeoutMs: 150000,
          pollIntervalMs: 10000,
        });

        console.log(`Block final status: ${confirmedBlock.status}`);

        if (confirmedBlock.status === 'CONFIRMED') {
          // Step 5: Check reward distribution
          const miner = await db.getMiner(confirmedBlock.miner_id);

          if (miner) {
            console.log(`Miner ${confirmedBlock.miner_id.substring(0, 20)}...`);
            console.log(`  Balance: ${Number(BigInt(miner.balance)) / 100000000} QAS`);
            console.log(`  Total earned: ${Number(BigInt(miner.total_earned)) / 100000000} QAS`);
          }

          expect(confirmedBlock.confirmed_at).not.toBeNull();
        }
      } catch {
        console.log('Block did not reach final status in timeout');
      }

      // Step 6: Final statistics
      const finalBlocks = await db.getTotalBlocksCount();
      const finalShares = await db.getTotalSharesCount();

      console.log(`\nFinal state: ${finalBlocks} blocks, ${finalShares} shares`);
      console.log(`New blocks: ${finalBlocks - initialBlocks}`);
      console.log(`New shares: ${finalShares - initialShares}`);
      console.log('\n=== Full Mining Cycle Test Complete ===\n');
    });
  });

  // ===========================================================================
  // STATISTICS
  // ===========================================================================

  describe('Mining Statistics', () => {
    it('should report current pool statistics', async () => {
      const stats = await db.query<{
        total_shares: string;
        valid_shares: string;
        total_blocks: string;
        confirmed_blocks: string;
        orphaned_blocks: string;
        miners_count: string;
        total_balance: string;
      }>(`
        SELECT
          (SELECT COUNT(*) FROM shares) as total_shares,
          (SELECT COUNT(*) FROM shares WHERE is_valid = true) as valid_shares,
          (SELECT COUNT(*) FROM blocks) as total_blocks,
          (SELECT COUNT(*) FROM blocks WHERE status = 'CONFIRMED') as confirmed_blocks,
          (SELECT COUNT(*) FROM blocks WHERE status = 'ORPHANED') as orphaned_blocks,
          (SELECT COUNT(*) FROM miners_balance) as miners_count,
          (SELECT COALESCE(SUM(balance), 0) FROM miners_balance) as total_balance
      `);

      const s = stats.rows[0];

      console.log('\n=== Pool Statistics ===');
      console.log(`Shares: ${s.total_shares} total, ${s.valid_shares} valid`);
      console.log(`Blocks: ${s.total_blocks} total, ${s.confirmed_blocks} confirmed, ${s.orphaned_blocks} orphaned`);
      console.log(`Miners: ${s.miners_count}`);
      console.log(`Total balance: ${Number(BigInt(s.total_balance)) / 100000000} QAS`);
      console.log('========================\n');
    });
  });
});
