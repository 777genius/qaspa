/**
 * Wait Utilities for E2E Tests
 *
 * Utilities for waiting on blockchain events and database state changes.
 */

import { Pool } from 'pg';
import type { E2EDatabase, BlockRecord } from './database-utils';
import { DEVNET_CONFIG } from './devnet-config';

// =============================================================================
// WAIT FOR BLOCK
// =============================================================================

export interface WaitForBlockOptions {
  timeoutMs?: number;
  pollIntervalMs?: number;
  status?: 'PENDING' | 'CONFIRMED' | 'ORPHANED' | 'REJECTED';
}

export interface BlockFoundResult {
  blockHash: string;
  daaScore: bigint;
  minerId: string;
  rewardAmount: bigint;
}

/**
 * Wait for a block to appear in the database
 */
export async function waitForBlock(
  db: E2EDatabase,
  minerId: string,
  options: WaitForBlockOptions = {}
): Promise<BlockFoundResult> {
  const {
    timeoutMs = DEVNET_CONFIG.test.blockWaitTimeoutMs,
    pollIntervalMs = 2000,
    status,
  } = options;

  const startTime = Date.now();

  while (Date.now() - startTime < timeoutMs) {
    let query = `
      SELECT block_hash, daa_score, miner_id, reward_amount
      FROM blocks
      WHERE miner_id = $1
    `;
    const params: (string | undefined)[] = [minerId];

    if (status) {
      query += ` AND status = $2`;
      params.push(status);
    }

    query += ` ORDER BY found_at DESC LIMIT 1`;

    const result = await db.query<{
      block_hash: string;
      daa_score: string;
      miner_id: string;
      reward_amount: string;
    }>(query, params);

    if (result.rows.length > 0) {
      const row = result.rows[0];
      return {
        blockHash: row.block_hash,
        daaScore: BigInt(row.daa_score),
        minerId: row.miner_id,
        rewardAmount: BigInt(row.reward_amount),
      };
    }

    await sleep(pollIntervalMs);
  }

  throw new Error(`Timeout waiting for block from miner ${minerId} after ${timeoutMs}ms`);
}

/**
 * Wait for any new block to appear
 */
export async function waitForAnyBlock(
  db: E2EDatabase,
  options: Omit<WaitForBlockOptions, 'status'> & { afterId?: number } = {}
): Promise<BlockFoundResult> {
  const {
    timeoutMs = DEVNET_CONFIG.test.blockWaitTimeoutMs,
    pollIntervalMs = 2000,
    afterId = 0,
  } = options;

  const startTime = Date.now();

  while (Date.now() - startTime < timeoutMs) {
    const result = await db.query<{
      block_hash: string;
      daa_score: string;
      miner_id: string;
      reward_amount: string;
    }>(
      `
      SELECT block_hash, daa_score, miner_id, reward_amount
      FROM blocks
      WHERE id > $1
      ORDER BY found_at DESC
      LIMIT 1
      `,
      [afterId]
    );

    if (result.rows.length > 0) {
      const row = result.rows[0];
      return {
        blockHash: row.block_hash,
        daaScore: BigInt(row.daa_score),
        minerId: row.miner_id,
        rewardAmount: BigInt(row.reward_amount),
      };
    }

    await sleep(pollIntervalMs);
  }

  throw new Error(`Timeout waiting for any new block after ${timeoutMs}ms`);
}

// =============================================================================
// WAIT FOR BLOCK CONFIRMATION
// =============================================================================

export interface WaitForConfirmationOptions {
  timeoutMs?: number;
  pollIntervalMs?: number;
}

/**
 * Wait for block to reach a specific status
 */
export async function waitForBlockConfirmation(
  db: E2EDatabase,
  blockHash: string,
  expectedStatus: 'CONFIRMED' | 'ORPHANED' | 'REJECTED',
  options: WaitForConfirmationOptions = {}
): Promise<BlockRecord> {
  const {
    timeoutMs = DEVNET_CONFIG.test.confirmationWaitTimeoutMs,
    pollIntervalMs = 3000,
  } = options;

  const startTime = Date.now();

  while (Date.now() - startTime < timeoutMs) {
    const block = await db.getBlock(blockHash);

    if (!block) {
      throw new Error(`Block ${blockHash} not found in database`);
    }

    if (block.status === expectedStatus) {
      return block;
    }

    // If status changed to something else unexpected, fail early
    if (block.status !== 'PENDING') {
      throw new Error(
        `Block ${blockHash} reached unexpected status: ${block.status} (expected: ${expectedStatus})`
      );
    }

    await sleep(pollIntervalMs);
  }

  const block = await db.getBlock(blockHash);
  throw new Error(
    `Timeout waiting for block ${blockHash} to become ${expectedStatus}. ` +
      `Current status: ${block?.status ?? 'unknown'}, ` +
      `confirmations: ${block?.confirmation_count ?? 0}`
  );
}

/**
 * Wait for block to be confirmed or orphaned
 */
export async function waitForBlockFinalStatus(
  db: E2EDatabase,
  blockHash: string,
  options: WaitForConfirmationOptions = {}
): Promise<BlockRecord> {
  const {
    timeoutMs = DEVNET_CONFIG.test.confirmationWaitTimeoutMs,
    pollIntervalMs = 3000,
  } = options;

  const startTime = Date.now();

  while (Date.now() - startTime < timeoutMs) {
    const block = await db.getBlock(blockHash);

    if (!block) {
      throw new Error(`Block ${blockHash} not found in database`);
    }

    if (block.status === 'CONFIRMED' || block.status === 'ORPHANED' || block.status === 'REJECTED') {
      return block;
    }

    await sleep(pollIntervalMs);
  }

  const block = await db.getBlock(blockHash);
  throw new Error(
    `Timeout waiting for block ${blockHash} to reach final status. ` +
      `Current status: ${block?.status ?? 'unknown'}`
  );
}

// =============================================================================
// WAIT FOR MINER BALANCE
// =============================================================================

export interface WaitForBalanceOptions {
  timeoutMs?: number;
  pollIntervalMs?: number;
}

/**
 * Wait for miner balance to reach minimum amount
 */
export async function waitForMinerBalance(
  db: E2EDatabase,
  minerId: string,
  minBalance: bigint,
  options: WaitForBalanceOptions = {}
): Promise<bigint> {
  const { timeoutMs = 60000, pollIntervalMs = 2000 } = options;

  const startTime = Date.now();

  while (Date.now() - startTime < timeoutMs) {
    const balance = await db.getMinerBalance(minerId);

    if (balance >= minBalance) {
      return balance;
    }

    await sleep(pollIntervalMs);
  }

  const currentBalance = await db.getMinerBalance(minerId);
  throw new Error(
    `Timeout waiting for miner ${minerId} balance to reach ${minBalance}. ` +
      `Current balance: ${currentBalance}`
  );
}

/**
 * Wait for miner balance to change from initial value
 */
export async function waitForBalanceChange(
  db: E2EDatabase,
  minerId: string,
  initialBalance: bigint,
  options: WaitForBalanceOptions = {}
): Promise<bigint> {
  const { timeoutMs = 60000, pollIntervalMs = 2000 } = options;

  const startTime = Date.now();

  while (Date.now() - startTime < timeoutMs) {
    const balance = await db.getMinerBalance(minerId);

    if (balance !== initialBalance) {
      return balance;
    }

    await sleep(pollIntervalMs);
  }

  throw new Error(`Timeout waiting for miner ${minerId} balance to change from ${initialBalance}`);
}

// =============================================================================
// WAIT FOR PAYOUT
// =============================================================================

export interface WaitForPayoutOptions {
  timeoutMs?: number;
  pollIntervalMs?: number;
}

/**
 * Wait for payout to be created for miner
 */
export async function waitForPayout(
  db: E2EDatabase,
  minerId: string,
  options: WaitForPayoutOptions = {}
): Promise<void> {
  const { timeoutMs = 60000, pollIntervalMs = 2000 } = options;

  const startTime = Date.now();

  while (Date.now() - startTime < timeoutMs) {
    const payouts = await db.getStealthPayoutsForMiner(minerId);

    if (payouts.length > 0) {
      return;
    }

    await sleep(pollIntervalMs);
  }

  throw new Error(`Timeout waiting for payout to be created for miner ${minerId}`);
}

/**
 * Wait for payout to reach specific status
 */
export async function waitForPayoutStatus(
  db: E2EDatabase,
  minerId: string,
  expectedStatus: 'PENDING' | 'BROADCASTING' | 'CONFIRMED' | 'FAILED',
  options: WaitForPayoutOptions = {}
): Promise<void> {
  const { timeoutMs = 120000, pollIntervalMs = 3000 } = options;

  const startTime = Date.now();

  while (Date.now() - startTime < timeoutMs) {
    const payouts = await db.getStealthPayoutsForMiner(minerId);

    if (payouts.some((p) => p.status === expectedStatus)) {
      return;
    }

    await sleep(pollIntervalMs);
  }

  const payouts = await db.getStealthPayoutsForMiner(minerId);
  throw new Error(
    `Timeout waiting for payout status ${expectedStatus} for miner ${minerId}. ` +
      `Current statuses: ${payouts.map((p) => p.status).join(', ')}`
  );
}

// =============================================================================
// WAIT FOR SHARES
// =============================================================================

/**
 * Wait for shares to appear for miner
 */
export async function waitForShares(
  db: E2EDatabase,
  minerId: string,
  minCount: number,
  options: { timeoutMs?: number; pollIntervalMs?: number } = {}
): Promise<number> {
  const { timeoutMs = 30000, pollIntervalMs = 1000 } = options;

  const startTime = Date.now();

  while (Date.now() - startTime < timeoutMs) {
    const count = await db.countSharesForMiner(minerId);

    if (count >= minCount) {
      return count;
    }

    await sleep(pollIntervalMs);
  }

  const currentCount = await db.countSharesForMiner(minerId);
  throw new Error(
    `Timeout waiting for ${minCount} shares from miner ${minerId}. ` +
      `Current count: ${currentCount}`
  );
}

// =============================================================================
// UTILITY FUNCTIONS
// =============================================================================

/**
 * Sleep for specified milliseconds
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Retry a function until it succeeds or timeout
 */
export async function retry<T>(
  fn: () => Promise<T>,
  options: {
    maxAttempts?: number;
    delayMs?: number;
    timeoutMs?: number;
  } = {}
): Promise<T> {
  const { maxAttempts = 10, delayMs = 1000, timeoutMs = 30000 } = options;

  const startTime = Date.now();
  let lastError: Error | undefined;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (Date.now() - startTime > timeoutMs) {
      break;
    }

    try {
      return await fn();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));

      if (attempt < maxAttempts) {
        await sleep(delayMs);
      }
    }
  }

  throw lastError ?? new Error('Retry failed: unknown error');
}
