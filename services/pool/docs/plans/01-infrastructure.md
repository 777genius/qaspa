# Phase 1: Infrastructure Setup

**Design Document — Phase 1 of 6**

| Field | Value |
|-------|-------|
| Parent Document | [00-overview.md](./00-overview.md) |
| Duration | 2 days |
| Status | Draft |

---

## Table of Contents

1. [Overview](#overview)
2. [Day 1: Configuration & Database](#day-1-configuration--database)
3. [Day 2: Interfaces & Metrics](#day-2-interfaces--metrics)
4. [Deliverables Checklist](#deliverables-checklist)
5. [Verification Steps](#verification-steps)

---

## Overview

Phase 1 establishes the foundation for the wallet and reward system:
- Configuration schema for new modules
- Database migrations for reward tracking
- Core interfaces (contracts)
- Prometheus metrics

---

## Day 1: Configuration & Database

### Task 1.1: Directory Structure

Create the following directory structure:

```bash
mkdir -p src/features/rewards/{domain/events,application/handlers,infrastructure,strategies}
mkdir -p src/wallet/{domain,application,infrastructure}
```

**Result:**
```
src/
├── features/
│   └── rewards/
│       ├── domain/
│       │   └── events/
│       ├── application/
│       │   └── handlers/
│       ├── infrastructure/
│       └── strategies/
└── wallet/
    ├── domain/
    ├── application/
    └── infrastructure/
```

---

### Task 1.2: Configuration Schema

**File:** `src/config/schema.ts`

**Changes:**

```typescript
import { z } from 'zod';

// ============================================
// NEW: Reward Strategy Configuration
// ============================================

export const rewardStrategySchema = z.enum(['PPLNS', 'PPS', 'SOLO']);
export type RewardStrategy = z.infer<typeof rewardStrategySchema>;

export const rewardConfigSchema = z.object({
  /**
   * The reward distribution strategy to use.
   * - PPLNS: Pay Per Last N Shares (recommended)
   * - PPS: Pay Per Share (pool takes variance risk)
   * - SOLO: Full reward to block finder (legacy)
   */
  strategy: rewardStrategySchema.default('PPLNS'),

  /**
   * Pool fee percentage (0-100).
   * Deducted from block reward before distribution.
   */
  poolFeePercent: z.number().min(0).max(100).default(1),

  /**
   * PPLNS window size (number of shares).
   * Larger window = more stable rewards but slower response to hashrate changes.
   * Recommended: 2 * expected_shares_per_block
   */
  pplnsWindowSize: z.number().int().positive().default(100000),

  /**
   * PPS share value in sompi.
   * Only used when strategy = 'PPS'.
   * Should be calculated based on network difficulty and block reward.
   */
  ppsShareValue: z.coerce.bigint().optional(),

  /**
   * Minimum payout amount in sompi.
   * Miners with balance below this won't receive payouts.
   * Default: 1 QAS = 100,000,000 sompi
   */
  minPayoutAmount: z.coerce.bigint().default(BigInt(100000000)),

  /**
   * Payout interval in milliseconds.
   * How often the payout processor runs.
   * Default: 1 hour = 3,600,000 ms
   */
  payoutIntervalMs: z.number().int().positive().default(3600000),
});

export type RewardConfig = z.infer<typeof rewardConfigSchema>;

// ============================================
// NEW: Wallet Configuration
// ============================================

export const walletConfigSchema = z.object({
  /**
   * Pool wallet private key (hex-encoded).
   * WARNING: Only use for development!
   * For production, use privateKeyFile instead.
   */
  privateKey: z.string().optional(),

  /**
   * Path to encrypted private key file.
   * Recommended for production deployments.
   */
  privateKeyFile: z.string().optional(),

  /**
   * Minimum pool balance to maintain (in sompi).
   * Payouts will be paused if balance drops below this.
   * Default: 100 QAS = 10,000,000,000 sompi
   */
  minPoolBalance: z.coerce.bigint().default(BigInt(10000000000)),

  /**
   * Maximum transaction outputs per batch.
   * Kaspa supports up to 50 outputs per transaction.
   */
  maxOutputsPerTx: z.number().int().min(1).max(50).default(50),

  /**
   * Transaction priority fee in sompi.
   * Set to 0 for standard priority.
   */
  priorityFee: z.coerce.bigint().default(BigInt(0)),

  /**
   * Maximum retry attempts for failed transactions.
   */
  maxRetries: z.number().int().min(1).max(10).default(3),

  /**
   * Base retry delay in milliseconds.
   * Actual delay: baseRetryDelayMs * 2^attempt
   */
  baseRetryDelayMs: z.number().int().positive().default(1000),
})
.refine(
  (data) => data.privateKey || data.privateKeyFile,
  {
    message: 'Either privateKey or privateKeyFile must be provided',
    path: ['privateKey'],
  }
);

export type WalletConfig = z.infer<typeof walletConfigSchema>;

// ============================================
// Updated Main Config Schema
// ============================================

export const configSchema = z.object({
  // ... existing fields ...

  /**
   * Reward distribution configuration.
   */
  rewards: rewardConfigSchema.default({}),

  /**
   * Pool wallet configuration.
   */
  wallet: walletConfigSchema,
});

export type PoolConfig = z.infer<typeof configSchema>;
```

**Environment Variables:**

```env
# =====================================
# Reward Configuration
# =====================================

# Strategy: PPLNS | PPS | SOLO
REWARD_STRATEGY=PPLNS

# Pool fee (percentage)
POOL_FEE_PERCENT=1

# PPLNS window size (number of shares)
PPLNS_WINDOW_SIZE=100000

# PPS share value (only for PPS strategy)
# PPS_SHARE_VALUE=1000000

# Minimum payout (sompi)
MIN_PAYOUT_AMOUNT=100000000

# Payout interval (ms)
PAYOUT_INTERVAL_MS=3600000

# =====================================
# Wallet Configuration
# =====================================

# Private key (DEVELOPMENT ONLY!)
# WALLET_PRIVATE_KEY=your_hex_private_key

# Encrypted key file path (RECOMMENDED FOR PRODUCTION)
WALLET_PRIVATE_KEY_FILE=/etc/qaspa-pool/wallet.key

# Minimum pool balance (sompi)
WALLET_MIN_POOL_BALANCE=10000000000

# Max outputs per transaction
WALLET_MAX_OUTPUTS_PER_TX=50

# Max retry attempts
WALLET_MAX_RETRIES=3
```

---

### Task 1.3: Database Migration

**File:** `sql/004_rewards.sql`

```sql
-- ============================================
-- Migration: 004_rewards
-- Description: Add tables for reward distribution tracking
-- Author: Engineering Team
-- Date: 2025-12-27
-- ============================================

BEGIN;

-- ============================================
-- 1. Reward Distributions Table
-- ============================================
-- Tracks each block's reward distribution

CREATE TABLE IF NOT EXISTS reward_distributions (
  id SERIAL PRIMARY KEY,

  -- Block identification
  block_hash VARCHAR(64) NOT NULL UNIQUE,
  block_daa_score BIGINT NOT NULL,

  -- Strategy used
  strategy VARCHAR(20) NOT NULL CHECK (strategy IN ('PPLNS', 'PPS', 'SOLO')),

  -- Amounts (all in sompi)
  block_reward BIGINT NOT NULL CHECK (block_reward >= 0),
  pool_fee_amount BIGINT NOT NULL CHECK (pool_fee_amount >= 0),
  total_distributed BIGINT NOT NULL CHECK (total_distributed >= 0),

  -- Share window metadata
  window_size INTEGER,
  window_total_difficulty DOUBLE PRECISION,

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,

  -- Constraints
  CONSTRAINT valid_distribution CHECK (
    block_reward >= pool_fee_amount + total_distributed
  )
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_reward_distributions_block_hash
  ON reward_distributions(block_hash);
CREATE INDEX IF NOT EXISTS idx_reward_distributions_created_at
  ON reward_distributions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reward_distributions_strategy
  ON reward_distributions(strategy);

COMMENT ON TABLE reward_distributions IS
  'Tracks reward distribution for each confirmed block';

-- ============================================
-- 2. Miner Rewards Table
-- ============================================
-- Individual miner rewards per distribution

CREATE TABLE IF NOT EXISTS miner_rewards (
  id SERIAL PRIMARY KEY,

  -- Foreign key to distribution
  distribution_id INTEGER NOT NULL
    REFERENCES reward_distributions(id) ON DELETE CASCADE,

  -- Miner identification
  miner_id VARCHAR(255) NOT NULL,

  -- Reward details
  amount BIGINT NOT NULL CHECK (amount >= 0),
  share_count INTEGER CHECK (share_count >= 0),
  share_percentage DECIMAL(7,4) CHECK (share_percentage >= 0 AND share_percentage <= 100),

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,

  -- Unique constraint: one reward per miner per distribution
  UNIQUE (distribution_id, miner_id)
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_miner_rewards_distribution
  ON miner_rewards(distribution_id);
CREATE INDEX IF NOT EXISTS idx_miner_rewards_miner
  ON miner_rewards(miner_id);
CREATE INDEX IF NOT EXISTS idx_miner_rewards_miner_created
  ON miner_rewards(miner_id, created_at DESC);

COMMENT ON TABLE miner_rewards IS
  'Individual miner rewards within each block distribution';

-- ============================================
-- 3. Add Column to Blocks Table
-- ============================================
-- Track whether rewards have been distributed

ALTER TABLE blocks
  ADD COLUMN IF NOT EXISTS rewards_distributed BOOLEAN DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_blocks_rewards_pending
  ON blocks(id) WHERE rewards_distributed = FALSE AND status = 'CONFIRMED';

-- ============================================
-- 4. Optimized Index for PPLNS Share Window
-- ============================================
-- Covering index for efficient share window queries

CREATE INDEX IF NOT EXISTS idx_shares_pplns_window
  ON shares (daa_score DESC, miner_id, difficulty)
  WHERE is_valid = TRUE;

COMMENT ON INDEX idx_shares_pplns_window IS
  'Optimized for PPLNS share window queries';

-- ============================================
-- 5. View: Current Share Window Stats
-- ============================================
-- Provides pre-aggregated stats for monitoring

CREATE OR REPLACE VIEW share_window_stats AS
SELECT
  miner_id,
  COUNT(*) as share_count,
  SUM(difficulty) as total_difficulty,
  MAX(created_at) as last_share_at,
  MIN(created_at) as first_share_at
FROM (
  SELECT miner_id, difficulty, created_at
  FROM shares
  WHERE is_valid = TRUE
  ORDER BY daa_score DESC
  LIMIT 100000  -- Default window size
) recent_shares
GROUP BY miner_id
ORDER BY total_difficulty DESC;

COMMENT ON VIEW share_window_stats IS
  'Aggregated share statistics for current PPLNS window';

-- ============================================
-- 6. Update schema_migrations
-- ============================================

INSERT INTO schema_migrations (version, applied_at)
VALUES ('004', NOW())
ON CONFLICT (version) DO NOTHING;

COMMIT;
```

**Rollback Script:** `sql/004_rewards_rollback.sql`

```sql
-- Rollback for migration 004_rewards

BEGIN;

DROP VIEW IF EXISTS share_window_stats;
DROP INDEX IF EXISTS idx_shares_pplns_window;
ALTER TABLE blocks DROP COLUMN IF EXISTS rewards_distributed;
DROP TABLE IF EXISTS miner_rewards;
DROP TABLE IF EXISTS reward_distributions;
DELETE FROM schema_migrations WHERE version = '004';

COMMIT;
```

---

## Day 2: Interfaces & Metrics

### Task 2.1: Core Type Definitions

**File:** `src/features/rewards/domain/types.ts`

```typescript
/**
 * Core types for the reward distribution system.
 */

/**
 * Represents a miner's share statistics within a window.
 */
export interface MinerShareStats {
  /** Unique miner identifier */
  minerId: string;

  /** Number of valid shares in the window */
  shareCount: number;

  /** Sum of share difficulties */
  totalDifficulty: bigint;

  /** Percentage of total window difficulty (0-100) */
  percentage: number;
}

/**
 * Represents the share window for reward calculation.
 */
export interface ShareWindow {
  /** All shares in the window */
  shares: Share[];

  /** Total difficulty of all shares */
  totalDifficulty: bigint;

  /** Aggregated stats per miner */
  minerShares: Map<string, MinerShareStats>;

  /** Window metadata */
  windowSize: number;
  startDaaScore: bigint;
  endDaaScore: bigint;
}

/**
 * Context for reward calculation.
 */
export interface RewardContext {
  /** Hash of the confirmed block */
  blockHash: string;

  /** DAA score of the confirmed block */
  blockDaaScore: bigint;

  /** Miner ID who found the block */
  finderId: string;

  /** Block reward in sompi (before pool fee) */
  blockReward: bigint;

  /** Share window for distribution calculation */
  shares: ShareWindow;
}

/**
 * Result of reward calculation.
 */
export interface RewardDistribution {
  /** Map of miner ID to reward amount in sompi */
  rewards: Map<string, bigint>;

  /** Pool fee deducted in sompi */
  poolFeeAmount: bigint;

  /** Total amount distributed to miners */
  totalDistributed: bigint;

  /** Strategy used for calculation */
  strategyName: string;

  /** Calculation metadata */
  metadata: {
    windowSize: number;
    minerCount: number;
    calculatedAt: Date;
  };
}

/**
 * Share record from database.
 */
export interface Share {
  id: bigint;
  minerId: string;
  workerName: string | null;
  difficulty: number;
  daaScore: bigint;
  isValid: boolean;
  createdAt: Date;
}
```

---

### Task 2.2: Strategy Interface

**File:** `src/features/rewards/strategies/reward-strategy.interface.ts`

```typescript
import type { RewardContext, RewardDistribution } from '../domain/types';

/**
 * Interface for reward distribution strategies.
 *
 * Implements the Strategy Pattern to allow flexible, pluggable
 * reward calculation algorithms.
 *
 * @example
 * ```typescript
 * class MyCustomStrategy implements RewardStrategy {
 *   readonly name = 'CUSTOM';
 *   readonly description = 'My custom reward distribution';
 *
 *   async calculateRewards(
 *     blockReward: bigint,
 *     poolFeePercent: number,
 *     context: RewardContext
 *   ): Promise<RewardDistribution> {
 *     // Custom implementation
 *   }
 * }
 * ```
 */
export interface RewardStrategy {
  /**
   * Unique identifier for the strategy.
   * Used in configuration and logging.
   */
  readonly name: string;

  /**
   * Human-readable description of the strategy.
   */
  readonly description: string;

  /**
   * Calculate reward distribution for a confirmed block.
   *
   * @param blockReward - Total block reward in sompi (before fees)
   * @param poolFeePercent - Pool fee percentage (0-100)
   * @param context - Context including share window and block info
   * @returns Promise resolving to reward distribution
   *
   * @throws {InsufficientSharesError} If share window is empty and strategy requires shares
   * @throws {InvalidContextError} If context is malformed
   */
  calculateRewards(
    blockReward: bigint,
    poolFeePercent: number,
    context: RewardContext
  ): Promise<RewardDistribution>;

  /**
   * Validate that the strategy can operate with the given context.
   * Called before calculateRewards.
   *
   * @param context - Context to validate
   * @returns True if valid, throws otherwise
   */
  validateContext?(context: RewardContext): boolean;
}

/**
 * Error thrown when share window has insufficient shares.
 */
export class InsufficientSharesError extends Error {
  constructor(
    public readonly required: number,
    public readonly actual: number
  ) {
    super(`Insufficient shares: required ${required}, got ${actual}`);
    this.name = 'InsufficientSharesError';
  }
}

/**
 * Error thrown when reward context is invalid.
 */
export class InvalidContextError extends Error {
  constructor(message: string) {
    super(`Invalid reward context: ${message}`);
    this.name = 'InvalidContextError';
  }
}
```

---

### Task 2.3: Wallet Interface

**File:** `src/wallet/domain/wallet.interface.ts`

```typescript
/**
 * Wallet interfaces following Interface Segregation Principle.
 * Split into Reader, Writer, and Tracker for flexibility.
 */

/**
 * UTXO (Unspent Transaction Output) representation.
 */
export interface Utxo {
  /** Transaction ID containing this output */
  txId: string;

  /** Output index within the transaction */
  outputIndex: number;

  /** Amount in sompi */
  amount: bigint;

  /** Script public key (hex) */
  scriptPublicKey: string;

  /** DAA score when UTXO was created */
  blockDaaScore: bigint;

  /** Whether this is a coinbase output */
  isCoinbase: boolean;

  /** Whether this UTXO is mature (spendable) */
  isMature?: boolean;
}

/**
 * Transaction output specification.
 */
export interface TransactionOutput {
  /** Recipient address (regular or stealth) */
  address: string;

  /** Amount in sompi */
  amount: bigint;

  /** Whether this is a stealth payment */
  isStealth?: boolean;

  /** Associated payout ID for tracking */
  payoutId?: number;
}

/**
 * Result of a transaction submission.
 */
export interface TransactionResult {
  /** Whether the transaction was successfully submitted */
  success: boolean;

  /** Transaction ID (if successful) */
  txId?: string;

  /** Error message (if failed) */
  error?: string;

  /** Additional transaction IDs if batch was split */
  additionalTxIds?: string[];
}

/**
 * Transaction confirmation status.
 */
export enum TransactionStatus {
  /** Transaction is in mempool, not yet confirmed */
  PENDING = 'PENDING',

  /** Transaction is confirmed in a block */
  CONFIRMED = 'CONFIRMED',

  /** Transaction failed (rejected, double-spend, etc.) */
  FAILED = 'FAILED',

  /** Transaction not found (may have expired from mempool) */
  NOT_FOUND = 'NOT_FOUND',
}

/**
 * Detailed transaction status information.
 */
export interface TransactionStatusInfo {
  status: TransactionStatus;
  txId: string;
  blockHash?: string;
  confirmations?: number;
  error?: string;
}

// ============================================
// Interface Segregation: Split Interfaces
// ============================================

/**
 * Read-only wallet operations.
 */
export interface WalletReader {
  /**
   * Get the wallet's public address.
   */
  getAddress(): string;

  /**
   * Get the wallet's current balance in sompi.
   */
  getBalance(): Promise<bigint>;

  /**
   * Get all UTXOs for the wallet.
   */
  getUtxos(): Promise<Utxo[]>;

  /**
   * Get only spendable (mature) UTXOs.
   */
  getSpendableUtxos(): Promise<Utxo[]>;
}

/**
 * Write wallet operations.
 */
export interface WalletWriter {
  /**
   * Create, sign, and broadcast a transaction.
   *
   * @param outputs - Transaction outputs
   * @returns Transaction result with ID(s)
   */
  sendTransaction(outputs: TransactionOutput[]): Promise<TransactionResult>;

  /**
   * Send transaction with retry logic.
   *
   * @param outputs - Transaction outputs
   * @param maxRetries - Maximum retry attempts
   * @returns Transaction result
   */
  sendTransactionWithRetry(
    outputs: TransactionOutput[],
    maxRetries?: number
  ): Promise<TransactionResult>;
}

/**
 * Transaction tracking operations.
 */
export interface TransactionTracker {
  /**
   * Get the status of a transaction.
   *
   * @param txId - Transaction ID to check
   */
  getTransactionStatus(txId: string): Promise<TransactionStatusInfo>;

  /**
   * Wait for a transaction to be confirmed.
   *
   * @param txId - Transaction ID to wait for
   * @param timeoutMs - Maximum time to wait
   * @returns True if confirmed, false if timeout
   */
  waitForConfirmation(txId: string, timeoutMs?: number): Promise<boolean>;
}

/**
 * Combined wallet interface with all operations.
 */
export interface Wallet extends WalletReader, WalletWriter, TransactionTracker {
  /**
   * Initialize the wallet (connect, load keys, etc.)
   */
  initialize(): Promise<void>;

  /**
   * Gracefully shutdown the wallet.
   */
  shutdown(): Promise<void>;

  /**
   * Check if wallet is healthy and operational.
   */
  isHealthy(): Promise<boolean>;
}
```

---

### Task 2.4: Prometheus Metrics

**File:** `src/monitoring/reward-metrics.ts`

```typescript
import { Counter, Gauge, Histogram, Registry } from 'prom-client';

/**
 * Prometheus metrics for reward and wallet systems.
 */
export class RewardMetrics {
  // ============================================
  // Reward Distribution Metrics
  // ============================================

  /** Total rewards distributed per strategy */
  public readonly rewardsDistributedTotal: Counter;

  /** Total amount distributed in sompi */
  public readonly rewardsAmountTotal: Counter;

  /** Pool fees collected in sompi */
  public readonly poolFeesTotal: Counter;

  /** Number of miners receiving rewards per block */
  public readonly minersRewardedPerBlock: Histogram;

  /** Time to calculate rewards */
  public readonly rewardCalculationDuration: Histogram;

  // ============================================
  // Wallet Metrics
  // ============================================

  /** Current pool wallet balance in sompi */
  public readonly walletBalance: Gauge;

  /** Number of spendable UTXOs */
  public readonly walletUtxoCount: Gauge;

  /** Total transactions sent */
  public readonly transactionsSentTotal: Counter;

  /** Transaction failures */
  public readonly transactionFailuresTotal: Counter;

  /** Transaction confirmation time */
  public readonly transactionConfirmationDuration: Histogram;

  // ============================================
  // Payout Metrics
  // ============================================

  /** Pending payouts count */
  public readonly pendingPayoutsCount: Gauge;

  /** Pending payouts amount in sompi */
  public readonly pendingPayoutsAmount: Gauge;

  /** Confirmed payouts total */
  public readonly confirmedPayoutsTotal: Counter;

  /** Failed payouts total */
  public readonly failedPayoutsTotal: Counter;

  /** Payout processing duration */
  public readonly payoutProcessingDuration: Histogram;

  constructor(registry: Registry) {
    // Reward metrics
    this.rewardsDistributedTotal = new Counter({
      name: 'qaspa_pool_rewards_distributed_total',
      help: 'Total number of reward distributions',
      labelNames: ['strategy'],
      registers: [registry],
    });

    this.rewardsAmountTotal = new Counter({
      name: 'qaspa_pool_rewards_amount_sompi_total',
      help: 'Total rewards distributed in sompi',
      labelNames: ['strategy'],
      registers: [registry],
    });

    this.poolFeesTotal = new Counter({
      name: 'qaspa_pool_fees_collected_sompi_total',
      help: 'Total pool fees collected in sompi',
      registers: [registry],
    });

    this.minersRewardedPerBlock = new Histogram({
      name: 'qaspa_pool_miners_rewarded_per_block',
      help: 'Number of miners receiving rewards per block',
      buckets: [1, 5, 10, 25, 50, 100, 250, 500, 1000],
      registers: [registry],
    });

    this.rewardCalculationDuration = new Histogram({
      name: 'qaspa_pool_reward_calculation_duration_seconds',
      help: 'Time to calculate reward distribution',
      buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
      registers: [registry],
    });

    // Wallet metrics
    this.walletBalance = new Gauge({
      name: 'qaspa_pool_wallet_balance_sompi',
      help: 'Current pool wallet balance in sompi',
      registers: [registry],
    });

    this.walletUtxoCount = new Gauge({
      name: 'qaspa_pool_wallet_utxo_count',
      help: 'Number of spendable UTXOs in wallet',
      registers: [registry],
    });

    this.transactionsSentTotal = new Counter({
      name: 'qaspa_pool_transactions_sent_total',
      help: 'Total transactions sent',
      labelNames: ['status'],
      registers: [registry],
    });

    this.transactionFailuresTotal = new Counter({
      name: 'qaspa_pool_transaction_failures_total',
      help: 'Total transaction failures',
      labelNames: ['reason'],
      registers: [registry],
    });

    this.transactionConfirmationDuration = new Histogram({
      name: 'qaspa_pool_transaction_confirmation_duration_seconds',
      help: 'Time for transaction confirmation',
      buckets: [1, 5, 10, 30, 60, 120, 300, 600],
      registers: [registry],
    });

    // Payout metrics
    this.pendingPayoutsCount = new Gauge({
      name: 'qaspa_pool_pending_payouts_count',
      help: 'Number of pending payouts',
      registers: [registry],
    });

    this.pendingPayoutsAmount = new Gauge({
      name: 'qaspa_pool_pending_payouts_amount_sompi',
      help: 'Total amount of pending payouts in sompi',
      registers: [registry],
    });

    this.confirmedPayoutsTotal = new Counter({
      name: 'qaspa_pool_confirmed_payouts_total',
      help: 'Total confirmed payouts',
      labelNames: ['type'], // 'stealth' or 'regular'
      registers: [registry],
    });

    this.failedPayoutsTotal = new Counter({
      name: 'qaspa_pool_failed_payouts_total',
      help: 'Total failed payouts',
      labelNames: ['reason'],
      registers: [registry],
    });

    this.payoutProcessingDuration = new Histogram({
      name: 'qaspa_pool_payout_processing_duration_seconds',
      help: 'Time to process payout batch',
      buckets: [0.1, 0.5, 1, 2.5, 5, 10, 30, 60],
      registers: [registry],
    });
  }
}

// Singleton instance
let metricsInstance: RewardMetrics | null = null;

export function getRewardMetrics(registry: Registry): RewardMetrics {
  if (!metricsInstance) {
    metricsInstance = new RewardMetrics(registry);
  }
  return metricsInstance;
}
```

---

## Deliverables Checklist

### Day 1

- [ ] Directory structure created
- [ ] `src/config/schema.ts` updated with rewards + wallet config
- [ ] `sql/004_rewards.sql` migration created
- [ ] `sql/004_rewards_rollback.sql` created
- [ ] Migration applied to dev database
- [ ] Environment variables documented

### Day 2

- [ ] `src/features/rewards/domain/types.ts` created
- [ ] `src/features/rewards/strategies/reward-strategy.interface.ts` created
- [ ] `src/wallet/domain/wallet.interface.ts` created
- [ ] `src/monitoring/reward-metrics.ts` created
- [ ] All interfaces exported via index files
- [ ] Type checking passes (`npm run type-check`)

---

## Verification Steps

### Database Migration

```bash
# Apply migration
psql -d qaspa_pool_dev -f sql/004_rewards.sql

# Verify tables
psql -d qaspa_pool_dev -c "\dt"
# Should show: reward_distributions, miner_rewards

# Verify indexes
psql -d qaspa_pool_dev -c "\di"
# Should show: idx_reward_distributions_*, idx_miner_rewards_*, idx_shares_pplns_window

# Verify view
psql -d qaspa_pool_dev -c "SELECT * FROM share_window_stats LIMIT 5;"
```

### Type Checking

```bash
# Run type checker
npm run type-check

# Should complete with no errors
```

### Config Validation

```bash
# Test config loading with new env vars
REWARD_STRATEGY=PPLNS \
WALLET_PRIVATE_KEY=test_key \
npm run dev

# Should start without config validation errors
```

---

## Next Phase

Proceed to [02-wallet-module.md](./02-wallet-module.md) for Wallet Module implementation.
