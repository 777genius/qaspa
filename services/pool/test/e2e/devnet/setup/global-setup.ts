/**
 * Global Setup for E2E Tests
 *
 * Vitest setup file that runs before all tests.
 * Verifies devnet infrastructure is running.
 */

import { beforeAll, afterAll } from 'vitest';
import { closeDatabase, getDatabase } from './database-utils';
import { ensureDevnetRunning, DEVNET_CONFIG } from './devnet-config';

// Flag to track if we've already verified infrastructure
let infrastructureVerified = false;

/**
 * Global setup - runs once before all tests
 */
beforeAll(async () => {
  if (!infrastructureVerified) {
    console.log('\n--- E2E Test Setup ---');
    console.log('Verifying devnet infrastructure...\n');

    try {
      await ensureDevnetRunning();
      console.log('Pool health check: OK');

      // Verify database connection
      const db = await getDatabase();
      const result = await db.query('SELECT NOW() as time');
      console.log(`Database connection: OK (${result.rows[0].time})`);

      infrastructureVerified = true;
      console.log('\nDevnet infrastructure ready!\n');
    } catch (error) {
      console.error('\n--- E2E Setup Failed ---');
      console.error((error as Error).message);
      console.error('\nTo start devnet infrastructure:');
      console.error('  cd testnet && make up-pool');
      console.error('\nFor full stack with miner:');
      console.error('  cd testnet && make up-full\n');
      throw error;
    }
  }
});

/**
 * Global teardown - runs once after all tests
 */
afterAll(async () => {
  await closeDatabase();
  console.log('\n--- E2E Tests Complete ---\n');
});

// Re-export utilities for convenience
export { DEVNET_CONFIG } from './devnet-config';
export { E2EDatabase, getDatabase, closeDatabase } from './database-utils';
export {
  waitForBlock,
  waitForAnyBlock,
  waitForBlockConfirmation,
  waitForBlockFinalStatus,
  waitForMinerBalance,
  waitForBalanceChange,
  waitForPayout,
  waitForPayoutStatus,
  waitForShares,
  retry,
} from './wait-for-block';
