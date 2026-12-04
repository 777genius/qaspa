/**
 * Payout Flow E2E Tests
 *
 * Tests payout creation and lifecycle with real database.
 * Verifies stealth payout generation and status transitions.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import {
  DEVNET_CONFIG,
  E2EDatabase,
  getDatabase,
  closeDatabase,
  waitForPayout,
  waitForPayoutStatus,
  waitForMinerBalance,
  type MinerInput,
} from '../setup';

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

/**
 * Generate random bytes as hex string
 */
function randomHex(length: number): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Generate a test stealth public key (32 bytes)
 */
function generateTestPubkey(): Buffer {
  return Buffer.from(randomHex(32), 'hex');
}

/**
 * Create a stealth miner with balance
 */
async function createStealthMiner(
  db: E2EDatabase,
  minerId: string,
  balance: bigint
): Promise<void> {
  const scanPubkey = generateTestPubkey();
  const spendPubkey = generateTestPubkey();

  await db.insertMiner({
    minerId,
    workerName: 'stealth-worker',
    isStealth: true,
    stealthScanPubkey: scanPubkey,
    stealthSpendPubkey: spendPubkey,
    balance,
  });
}

/**
 * Create a regular (non-stealth) miner with balance
 */
async function createRegularMiner(
  db: E2EDatabase,
  minerId: string,
  balance: bigint
): Promise<void> {
  await db.insertMiner({
    minerId,
    workerName: 'regular-worker',
    isStealth: false,
    payoutAddress: minerId,
    balance,
  });
}

// =============================================================================
// TESTS
// =============================================================================

describe('Payout Flow (Real Database)', () => {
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
  // MINER BALANCE
  // ===========================================================================

  describe('Miner Balance Management', () => {
    it('should create stealth miner with balance', async () => {
      const minerId = 'kaspadev:stealth-balance-test';
      const balance = 100_00000000n; // 100 QAS

      await createStealthMiner(db, minerId, balance);

      const miner = await db.getMiner(minerId);

      expect(miner).toBeDefined();
      expect(miner!.is_stealth).toBe(true);
      expect(BigInt(miner!.balance)).toBe(balance);
      expect(miner!.stealth_scan_pubkey).not.toBeNull();
      expect(miner!.stealth_spend_pubkey).not.toBeNull();
    });

    it('should create regular miner with balance', async () => {
      const minerId = 'kaspadev:regular-balance-test';
      const balance = 50_00000000n; // 50 QAS

      await createRegularMiner(db, minerId, balance);

      const miner = await db.getMiner(minerId);

      expect(miner).toBeDefined();
      expect(miner!.is_stealth).toBe(false);
      expect(BigInt(miner!.balance)).toBe(balance);
      expect(miner!.payout_address).toBe(minerId);
    });

    it('should update miner balance', async () => {
      const minerId = 'kaspadev:update-balance-test';

      await createRegularMiner(db, minerId, 10_00000000n);
      await db.updateMinerBalance(minerId, 5_00000000n);

      const balance = await db.getMinerBalance(minerId);
      expect(balance).toBe(15_00000000n);
    });

    it('should track total earned', async () => {
      const minerId = 'kaspadev:total-earned-test';

      await createRegularMiner(db, minerId, 0n);
      await db.updateMinerBalance(minerId, 100_00000000n);
      await db.updateMinerBalance(minerId, 50_00000000n);

      const miner = await db.getMiner(minerId);
      expect(BigInt(miner!.total_earned)).toBe(150_00000000n);
    });
  });

  // ===========================================================================
  // PAYOUT ELIGIBILITY
  // ===========================================================================

  describe('Payout Eligibility', () => {
    it('should identify miners with balance >= minPayout', async () => {
      const minPayout = BigInt(DEVNET_CONFIG.test.minPayoutAmount);

      // Miner with enough balance
      const eligibleMiner = 'kaspadev:eligible-miner';
      await createStealthMiner(db, eligibleMiner, minPayout);

      // Miner with insufficient balance
      const ineligibleMiner = 'kaspadev:ineligible-miner';
      await createStealthMiner(db, ineligibleMiner, minPayout - 1n);

      // Query eligible miners
      const result = await db.query<{ miner_id: string; balance: string }>(
        `
        SELECT miner_id, balance FROM miners_balance
        WHERE is_stealth = true AND balance >= $1
        `,
        [minPayout.toString()]
      );

      expect(result.rows.length).toBe(1);
      expect(result.rows[0].miner_id).toBe(eligibleMiner);
    });

    it('should exclude regular miners from stealth payouts', async () => {
      const minPayout = BigInt(DEVNET_CONFIG.test.minPayoutAmount);

      await createStealthMiner(db, 'kaspadev:stealth-for-payout', minPayout * 2n);
      await createRegularMiner(db, 'kaspadev:regular-for-payout', minPayout * 2n);

      const result = await db.query<{ miner_id: string }>(
        `
        SELECT miner_id FROM miners_balance
        WHERE is_stealth = true AND balance >= $1
        `,
        [minPayout.toString()]
      );

      expect(result.rows.length).toBe(1);
      expect(result.rows[0].miner_id).toBe('kaspadev:stealth-for-payout');
    });
  });

  // ===========================================================================
  // PAYOUT CREATION (Manual simulation)
  // ===========================================================================

  describe('Payout Creation', () => {
    it('should create stealth payout record', async () => {
      const minerId = 'kaspadev:payout-create-test';
      const amount = 100_00000000n;
      const ephemeralPubkey = Buffer.alloc(33, 0x02); // Compressed pubkey format
      const viewTag = 42;
      const destinationPubkey = generateTestPubkey();

      // Insert payout directly (simulating PayoutProcessor)
      await db.query(
        `
        INSERT INTO stealth_payouts (
          miner_id, worker_name, amount,
          ephemeral_pubkey, view_tag, destination_pubkey,
          status
        ) VALUES ($1, $2, $3, $4, $5, $6, 'PENDING')
        `,
        [
          minerId,
          'worker',
          amount.toString(),
          ephemeralPubkey,
          viewTag,
          destinationPubkey,
        ]
      );

      const payouts = await db.getStealthPayoutsForMiner(minerId);

      expect(payouts.length).toBe(1);
      expect(payouts[0].status).toBe('PENDING');
      expect(BigInt(payouts[0].amount)).toBe(amount);
      expect(payouts[0].view_tag).toBe(viewTag);
      expect(payouts[0].ephemeral_pubkey.length).toBe(33);
      expect(payouts[0].destination_pubkey.length).toBe(32);
    });

    it('should validate ephemeral pubkey length constraint', async () => {
      const invalidPubkey = Buffer.alloc(32); // Should be 33 bytes

      await expect(
        db.query(
          `
          INSERT INTO stealth_payouts (
            miner_id, amount, ephemeral_pubkey, view_tag, destination_pubkey
          ) VALUES ($1, $2, $3, $4, $5)
          `,
          [
            'test-miner',
            '100',
            invalidPubkey,
            0,
            generateTestPubkey(),
          ]
        )
      ).rejects.toThrow();
    });

    it('should validate view_tag range constraint', async () => {
      await expect(
        db.query(
          `
          INSERT INTO stealth_payouts (
            miner_id, amount, ephemeral_pubkey, view_tag, destination_pubkey
          ) VALUES ($1, $2, $3, $4, $5)
          `,
          [
            'test-miner',
            '100',
            Buffer.alloc(33, 0x02),
            256, // Invalid: should be 0-255
            generateTestPubkey(),
          ]
        )
      ).rejects.toThrow();
    });
  });

  // ===========================================================================
  // PAYOUT LIFECYCLE
  // ===========================================================================

  describe('Payout Lifecycle', () => {
    async function createTestPayout(
      minerId: string,
      status: string = 'PENDING'
    ): Promise<number> {
      const result = await db.query<{ id: number }>(
        `
        INSERT INTO stealth_payouts (
          miner_id, amount, ephemeral_pubkey, view_tag, destination_pubkey, status
        ) VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING id
        `,
        [
          minerId,
          '100000000',
          Buffer.alloc(33, 0x02),
          0,
          generateTestPubkey(),
          status,
        ]
      );
      return result.rows[0].id;
    }

    it('should transition PENDING -> BROADCASTING', async () => {
      const minerId = 'kaspadev:lifecycle-pending';
      const payoutId = await createTestPayout(minerId);

      await db.query(
        `UPDATE stealth_payouts SET status = 'BROADCASTING', transaction_id = $1 WHERE id = $2`,
        ['tx-hash-123', payoutId]
      );

      const payouts = await db.getStealthPayoutsForMiner(minerId);
      expect(payouts[0].status).toBe('BROADCASTING');
      expect(payouts[0].transaction_id).toBe('tx-hash-123');
    });

    it('should transition BROADCASTING -> CONFIRMED', async () => {
      const minerId = 'kaspadev:lifecycle-broadcasting';
      await createTestPayout(minerId, 'BROADCASTING');

      await db.query(
        `UPDATE stealth_payouts SET status = 'CONFIRMED', confirmed_at = NOW() WHERE miner_id = $1`,
        [minerId]
      );

      const payouts = await db.getStealthPayoutsForMiner(minerId);
      expect(payouts[0].status).toBe('CONFIRMED');
      expect(payouts[0].confirmed_at).not.toBeNull();
    });

    it('should transition BROADCASTING -> FAILED with retry', async () => {
      const minerId = 'kaspadev:lifecycle-failed';
      const payoutId = await createTestPayout(minerId, 'BROADCASTING');

      await db.query(
        `UPDATE stealth_payouts SET status = 'FAILED', error_message = $1, retry_count = retry_count + 1 WHERE id = $2`,
        ['Network timeout', payoutId]
      );

      const payouts = await db.getStealthPayoutsForMiner(minerId);
      expect(payouts[0].status).toBe('FAILED');
      expect(payouts[0].error_message).toBe('Network timeout');
      expect(payouts[0].retry_count).toBe(1);
    });

    it('should allow FAILED -> PENDING for retry', async () => {
      const minerId = 'kaspadev:lifecycle-retry';
      await createTestPayout(minerId, 'FAILED');

      await db.query(
        `UPDATE stealth_payouts SET status = 'PENDING', error_message = NULL WHERE miner_id = $1`,
        [minerId]
      );

      const payouts = await db.getStealthPayoutsForMiner(minerId);
      expect(payouts[0].status).toBe('PENDING');
    });
  });

  // ===========================================================================
  // PAYOUT QUERIES
  // ===========================================================================

  describe('Payout Queries', () => {
    it('should get pending payouts', async () => {
      // Create payouts with different statuses
      for (let i = 0; i < 3; i++) {
        await db.query(
          `
          INSERT INTO stealth_payouts (miner_id, amount, ephemeral_pubkey, view_tag, destination_pubkey, status)
          VALUES ($1, $2, $3, $4, $5, 'PENDING')
          `,
          [`miner-pending-${i}`, '100', Buffer.alloc(33, 0x02), i, generateTestPubkey()]
        );
      }

      // Create confirmed payout
      await db.query(
        `
        INSERT INTO stealth_payouts (miner_id, amount, ephemeral_pubkey, view_tag, destination_pubkey, status)
        VALUES ($1, $2, $3, $4, $5, 'CONFIRMED')
        `,
        ['miner-confirmed', '100', Buffer.alloc(33, 0x02), 0, generateTestPubkey()]
      );

      const pending = await db.getPendingPayouts();
      expect(pending.length).toBe(3);
      expect(pending.every((p) => p.status === 'PENDING')).toBe(true);
    });

    it('should count payouts by status', async () => {
      // Create various payouts
      await db.query(
        `
        INSERT INTO stealth_payouts (miner_id, amount, ephemeral_pubkey, view_tag, destination_pubkey, status)
        VALUES
          ('m1', '100', $1, 0, $2, 'PENDING'),
          ('m2', '100', $1, 1, $2, 'PENDING'),
          ('m3', '100', $1, 2, $2, 'BROADCASTING'),
          ('m4', '100', $1, 3, $2, 'CONFIRMED'),
          ('m5', '100', $1, 4, $2, 'CONFIRMED'),
          ('m6', '100', $1, 5, $2, 'CONFIRMED'),
          ('m7', '100', $1, 6, $2, 'FAILED')
        `,
        [Buffer.alloc(33, 0x02), generateTestPubkey()]
      );

      expect(await db.countPayoutsByStatus('PENDING')).toBe(2);
      expect(await db.countPayoutsByStatus('BROADCASTING')).toBe(1);
      expect(await db.countPayoutsByStatus('CONFIRMED')).toBe(3);
      expect(await db.countPayoutsByStatus('FAILED')).toBe(1);
    });
  });

  // ===========================================================================
  // BALANCE DEDUCTION
  // ===========================================================================

  describe('Balance Deduction', () => {
    it('should deduct balance when payout is created', async () => {
      const minerId = 'kaspadev:balance-deduct-test';
      const initialBalance = 100_00000000n;
      const payoutAmount = 50_00000000n;

      await createStealthMiner(db, minerId, initialBalance);

      // Simulate payout creation with balance deduction
      await db.query('UPDATE miners_balance SET balance = balance - $1 WHERE miner_id = $2', [
        payoutAmount.toString(),
        minerId,
      ]);

      await db.query(
        `
        INSERT INTO stealth_payouts (miner_id, amount, ephemeral_pubkey, view_tag, destination_pubkey, status)
        VALUES ($1, $2, $3, $4, $5, 'PENDING')
        `,
        [minerId, payoutAmount.toString(), Buffer.alloc(33, 0x02), 0, generateTestPubkey()]
      );

      const balance = await db.getMinerBalance(minerId);
      expect(balance).toBe(initialBalance - payoutAmount);
    });

    it('should restore balance when payout fails permanently', async () => {
      const minerId = 'kaspadev:balance-restore-test';
      const initialBalance = 100_00000000n;
      const payoutAmount = 50_00000000n;

      await createStealthMiner(db, minerId, initialBalance);

      // Deduct balance
      await db.query('UPDATE miners_balance SET balance = balance - $1 WHERE miner_id = $2', [
        payoutAmount.toString(),
        minerId,
      ]);

      // Simulate failed payout with max retries
      await db.query(
        `
        INSERT INTO stealth_payouts (miner_id, amount, ephemeral_pubkey, view_tag, destination_pubkey, status, retry_count)
        VALUES ($1, $2, $3, $4, $5, 'FAILED', 5)
        `,
        [minerId, payoutAmount.toString(), Buffer.alloc(33, 0x02), 0, generateTestPubkey()]
      );

      // Restore balance for permanent failure
      await db.query('UPDATE miners_balance SET balance = balance + $1 WHERE miner_id = $2', [
        payoutAmount.toString(),
        minerId,
      ]);

      const balance = await db.getMinerBalance(minerId);
      expect(balance).toBe(initialBalance);
    });
  });

  // ===========================================================================
  // TRANSACTION TRACKING
  // ===========================================================================

  describe('Transaction Tracking', () => {
    it('should store transaction details on broadcast', async () => {
      const minerId = 'kaspadev:tx-tracking-test';
      const txId = 'abcd1234567890abcdef';
      const outputIndex = 0;
      const blockHash = 'block-hash-xyz';
      const blockDaaScore = 123456n;

      await db.query(
        `
        INSERT INTO stealth_payouts (miner_id, amount, ephemeral_pubkey, view_tag, destination_pubkey, status)
        VALUES ($1, '100', $2, 0, $3, 'BROADCASTING')
        `,
        [minerId, Buffer.alloc(33, 0x02), generateTestPubkey()]
      );

      await db.query(
        `
        UPDATE stealth_payouts SET
          transaction_id = $1,
          output_index = $2,
          block_hash = $3,
          block_daa_score = $4,
          status = 'CONFIRMED',
          confirmed_at = NOW()
        WHERE miner_id = $5
        `,
        [txId, outputIndex, blockHash, blockDaaScore.toString(), minerId]
      );

      const payouts = await db.getStealthPayoutsForMiner(minerId);
      expect(payouts[0].transaction_id).toBe(txId);
      expect(payouts[0].output_index).toBe(outputIndex);
      expect(payouts[0].block_hash).toBe(blockHash);
      expect(BigInt(payouts[0].block_daa_score!)).toBe(blockDaaScore);
    });
  });

  // ===========================================================================
  // WAIT UTILITIES
  // ===========================================================================

  describe('Wait Utilities', () => {
    it('should wait for balance to reach minimum', async () => {
      const minerId = 'kaspadev:wait-balance-test';
      const targetBalance = 50_00000000n;

      await createRegularMiner(db, minerId, 0n);

      // Update balance in background
      setTimeout(async () => {
        await db.updateMinerBalance(minerId, targetBalance);
      }, 500);

      const balance = await waitForMinerBalance(db, minerId, targetBalance, {
        timeoutMs: 5000,
        pollIntervalMs: 200,
      });

      expect(balance).toBeGreaterThanOrEqual(targetBalance);
    });

    it('should wait for payout to be created', async () => {
      const minerId = 'kaspadev:wait-payout-test';

      // Create payout in background
      setTimeout(async () => {
        await db.query(
          `
          INSERT INTO stealth_payouts (miner_id, amount, ephemeral_pubkey, view_tag, destination_pubkey, status)
          VALUES ($1, '100', $2, 0, $3, 'PENDING')
          `,
          [minerId, Buffer.alloc(33, 0x02), generateTestPubkey()]
        );
      }, 500);

      await waitForPayout(db, minerId, {
        timeoutMs: 5000,
        pollIntervalMs: 200,
      });

      const payouts = await db.getStealthPayoutsForMiner(minerId);
      expect(payouts.length).toBe(1);
    });

    it('should wait for payout status change', async () => {
      const minerId = 'kaspadev:wait-status-test';

      // Create pending payout
      await db.query(
        `
        INSERT INTO stealth_payouts (miner_id, amount, ephemeral_pubkey, view_tag, destination_pubkey, status)
        VALUES ($1, '100', $2, 0, $3, 'PENDING')
        `,
        [minerId, Buffer.alloc(33, 0x02), generateTestPubkey()]
      );

      // Update status in background
      setTimeout(async () => {
        await db.query(
          `UPDATE stealth_payouts SET status = 'CONFIRMED' WHERE miner_id = $1`,
          [minerId]
        );
      }, 500);

      await waitForPayoutStatus(db, minerId, 'CONFIRMED', {
        timeoutMs: 5000,
        pollIntervalMs: 200,
      });

      const payouts = await db.getStealthPayoutsForMiner(minerId);
      expect(payouts[0].status).toBe('CONFIRMED');
    });
  });
});
