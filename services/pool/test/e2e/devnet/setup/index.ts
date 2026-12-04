/**
 * E2E Devnet Setup Module
 *
 * Exports all setup utilities for E2E tests.
 */

// Configuration
export { DEVNET_CONFIG, TEST_MINERS, isPoolHealthy, isPoolFullyHealthy, isDatabaseAccessible, ensureDevnetRunning } from './devnet-config';
export type { DevnetConfig } from './devnet-config';

// Database utilities
export {
  E2EDatabase,
  getDatabase,
  closeDatabase,
} from './database-utils';
export type {
  ShareInput,
  BlockInput,
  MinerInput,
  BlockRecord,
  MinerRecord,
  ShareRecord,
  StealthPayoutRecord,
} from './database-utils';

// Wait utilities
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
export type {
  WaitForBlockOptions,
  BlockFoundResult,
  WaitForConfirmationOptions,
  WaitForBalanceOptions,
  WaitForPayoutOptions,
} from './wait-for-block';
