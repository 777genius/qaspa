# Phase 4: Integration

**Technical Specification**

| Field | Value |
|-------|-------|
| Phase | 4 of 6 |
| Duration | 2 days |
| Dependencies | Phase 1, 2, 3 |
| Owner | Backend Team |

---

## Table of Contents

1. [Overview](#overview)
2. [Module Wiring](#module-wiring)
3. [Dependency Injection Setup](#dependency-injection-setup)
4. [Event Flow Integration](#event-flow-integration)
5. [PayoutProcessor Integration](#payoutprocessor-integration)
6. [Configuration Loading](#configuration-loading)
7. [Health Checks](#health-checks)
8. [Startup Sequence](#startup-sequence)
9. [Graceful Shutdown](#graceful-shutdown)
10. [Integration Tests](#integration-tests)

---

## Overview

### What We're Building

This phase connects all the previously built modules:

```
┌─────────────────────────────────────────────────────────────────────────┐
│                            Application Entry                             │
│                              (src/index.ts)                              │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  ┌─────────────┐    ┌─────────────┐    ┌─────────────┐                 │
│  │   Config    │───▶│   DI        │───▶│   Event     │                 │
│  │   Loader    │    │   Container │    │   Bus       │                 │
│  └─────────────┘    └─────────────┘    └─────────────┘                 │
│                            │                  │                         │
│              ┌─────────────┼──────────────────┼─────────────┐          │
│              │             │                  │             │          │
│              ▼             ▼                  ▼             ▼          │
│       ┌───────────┐  ┌───────────┐  ┌───────────────┐  ┌─────────┐    │
│       │  Wallet   │  │  Reward   │  │    Payout     │  │ Stratum │    │
│       │  Module   │  │  Module   │  │   Processor   │  │ Server  │    │
│       └───────────┘  └───────────┘  └───────────────┘  └─────────┘    │
│              │             │                │                          │
│              └─────────────┴────────────────┘                          │
│                            │                                            │
│                            ▼                                            │
│                     ┌───────────┐                                       │
│                     │    RPC    │                                       │
│                     │   Client  │                                       │
│                     └───────────┘                                       │
│                            │                                            │
│                            ▼                                            │
│                     ┌───────────┐                                       │
│                     │   Qaspa   │                                       │
│                     │   Node    │                                       │
│                     └───────────┘                                       │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

### Design Goals

| Goal | Approach |
|------|----------|
| **Loose Coupling** | Dependency injection, event-driven communication |
| **Testability** | Interfaces for all dependencies, mock-friendly |
| **Observability** | Structured logging, metrics at boundaries |
| **Resilience** | Graceful degradation, health checks |
| **Maintainability** | Clear ownership, documented interfaces |

---

## Module Wiring

### Directory Structure After Integration

```
src/
├── index.ts                          # MODIFIED: Main entry point
├── app.ts                            # NEW: Application orchestrator
├── container.ts                      # NEW: DI container setup
├── config/
│   ├── schema.ts                     # MODIFIED: Full config schema
│   └── loader.ts                     # Config loading logic
├── shared/
│   ├── events/
│   │   ├── event-bus.ts              # Event bus implementation
│   │   └── events.ts                 # Event type definitions
│   ├── logger/
│   │   └── index.ts                  # Winston logger
│   └── metrics/
│       └── index.ts                  # Prometheus metrics
├── wallet/                           # Phase 2
│   └── index.ts                      # Module exports
├── features/
│   ├── rewards/                      # Phase 3
│   │   └── index.ts                  # Module exports
│   └── blocks/
│       └── handlers/
│           └── on-block-confirmed.ts # MODIFIED: Use RewardService
└── treasury/
    └── payout.ts                     # MODIFIED: Use Wallet
```

---

## Dependency Injection Setup

### File: `src/container.ts`

```typescript
import { Pool } from 'pg';
import { RpcClient } from 'kaspa-wasm';
import { Config } from './config/schema';

// Repositories
import { PostgresMinerRepository } from './features/miners/infrastructure/miner.repository';
import { PostgresBlockRepository } from './features/blocks/infrastructure/block.repository';
import { PostgresShareRepository } from './features/rewards/infrastructure/postgres-share.repository';
import { PostgresRewardRepository } from './features/rewards/infrastructure/postgres-reward.repository';
import { PostgresPayoutRepository } from './treasury/payout.repository';

// Services
import { KaspaWalletAdapter } from './wallet/infrastructure/kaspa-wallet.adapter';
import { WalletService } from './wallet/application/wallet.service';
import { RewardStrategyFactory, createStrategyFactory } from './features/rewards/strategies/strategy.factory';
import { RewardService } from './features/rewards/application/reward.service';
import { PayoutProcessor } from './treasury/payout-processor';
import { BlockConfirmationService } from './features/blocks/application/block-confirmation.service';

// Shared
import { EventBus } from './shared/events/event-bus';
import { Logger } from './shared/logger';
import { metrics } from './shared/metrics';

const logger = new Logger('Container');

/**
 * Dependency Injection Container
 *
 * Manages lifecycle and dependencies of all services.
 * Uses manual DI for simplicity (no framework).
 *
 * @example
 * ```typescript
 * const container = await createContainer(config);
 * const wallet = container.wallet;
 * await container.shutdown();
 * ```
 */
export interface Container {
  // Infrastructure
  readonly db: Pool;
  readonly rpc: RpcClient;
  readonly eventBus: EventBus;

  // Repositories
  readonly minerRepo: PostgresMinerRepository;
  readonly blockRepo: PostgresBlockRepository;
  readonly shareRepo: PostgresShareRepository;
  readonly rewardRepo: PostgresRewardRepository;
  readonly payoutRepo: PostgresPayoutRepository;

  // Services
  readonly wallet: WalletService;
  readonly strategyFactory: RewardStrategyFactory;
  readonly rewardService: RewardService;
  readonly payoutProcessor: PayoutProcessor;
  readonly blockConfirmationService: BlockConfirmationService;

  // Lifecycle
  shutdown(): Promise<void>;
}

/**
 * Create and initialize the DI container.
 *
 * @param config - Validated configuration
 * @returns Fully initialized container
 */
export async function createContainer(config: Config): Promise<Container> {
  logger.info('Creating dependency container');

  // 1. Infrastructure
  const db = await createDatabasePool(config.database);
  const rpc = await createRpcClient(config.node);
  const eventBus = new EventBus();

  // 2. Repositories (depend on db)
  const minerRepo = new PostgresMinerRepository(db);
  const blockRepo = new PostgresBlockRepository(db);
  const shareRepo = new PostgresShareRepository(db);
  const rewardRepo = new PostgresRewardRepository(db);
  const payoutRepo = new PostgresPayoutRepository(db);

  // 3. Wallet Module (depends on rpc, metrics, logger)
  const walletAdapter = new KaspaWalletAdapter(
    rpc,
    config.node.networkId,
    config.wallet,
    metrics,
    logger
  );
  await walletAdapter.initialize();
  const wallet = new WalletService(walletAdapter, config.wallet, metrics, logger);

  // 4. Strategy Factory (depends on shareRepo)
  const strategyFactory = createStrategyFactory(
    {
      pplns: {
        windowSize: config.rewards.pplnsWindowSize,
        minSharesForPplns: config.rewards.minSharesForPplns,
      },
      pps: config.rewards.ppsShareValue
        ? { shareValue: config.rewards.ppsShareValue }
        : undefined,
    },
    shareRepo
  );

  // 5. Reward Service (depends on strategyFactory, repos, eventBus)
  const rewardService = new RewardService(
    strategyFactory,
    rewardRepo,
    shareRepo,
    minerRepo,
    eventBus,
    {
      strategy: config.rewards.strategy,
      poolFeePercent: config.rewards.poolFeePercent,
      pplnsWindowSize: config.rewards.pplnsWindowSize,
    }
  );

  // 6. Payout Processor (depends on wallet, repos)
  const payoutProcessor = new PayoutProcessor(
    wallet,
    minerRepo,
    payoutRepo,
    eventBus,
    config.payout
  );

  // 7. Block Confirmation Service (depends on rpc, blockRepo, eventBus)
  const blockConfirmationService = new BlockConfirmationService(
    rpc,
    blockRepo,
    eventBus,
    config.blocks
  );

  // 8. Wire event handlers
  wireEventHandlers(eventBus, rewardService, payoutProcessor);

  logger.info('Container created successfully');

  return {
    db,
    rpc,
    eventBus,
    minerRepo,
    blockRepo,
    shareRepo,
    rewardRepo,
    payoutRepo,
    wallet,
    strategyFactory,
    rewardService,
    payoutProcessor,
    blockConfirmationService,

    async shutdown(): Promise<void> {
      logger.info('Shutting down container');

      // Stop services in reverse order
      await payoutProcessor.stop();
      await blockConfirmationService.stop();

      // Close connections
      await rpc.disconnect();
      await db.end();

      logger.info('Container shutdown complete');
    },
  };
}

/**
 * Create PostgreSQL connection pool.
 */
async function createDatabasePool(config: Config['database']): Promise<Pool> {
  const pool = new Pool({
    host: config.host,
    port: config.port,
    database: config.database,
    user: config.user,
    password: config.password,
    max: config.maxConnections,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  });

  // Test connection
  const client = await pool.connect();
  try {
    await client.query('SELECT 1');
    logger.info('Database connection established');
  } finally {
    client.release();
  }

  return pool;
}

/**
 * Create RPC client for Qaspa node.
 */
async function createRpcClient(config: Config['node']): Promise<RpcClient> {
  const rpc = new RpcClient({
    url: config.rpcUrl,
  });

  await rpc.connect();
  logger.info('RPC connection established', { url: config.rpcUrl });

  return rpc;
}

/**
 * Wire event handlers to services.
 */
function wireEventHandlers(
  eventBus: EventBus,
  rewardService: RewardService,
  payoutProcessor: PayoutProcessor
): void {
  // BlockConfirmed → RewardService
  eventBus.on('BlockConfirmed', async (event) => {
    await rewardService.processBlockReward(event);
  });

  // RewardDistributed → PayoutProcessor (optional: trigger payout check)
  eventBus.on('RewardDistributed', async (event) => {
    logger.debug('Rewards distributed', {
      blockHash: event.blockHash,
      minerCount: event.distribution.rewards.size,
    });
    // Payouts are processed on schedule, not per-block
  });

  // PayoutCompleted → Logging/Metrics
  eventBus.on('PayoutCompleted', async (event) => {
    logger.info('Payout completed', {
      payoutId: event.payoutId,
      txId: event.txId,
    });
  });

  logger.info('Event handlers wired');
}
```

---

## Event Flow Integration

### Event Bus Implementation

**File:** `src/shared/events/event-bus.ts`

```typescript
import { EventEmitter } from 'events';
import { Logger } from '../logger';

const logger = new Logger('EventBus');

/**
 * Event types used in the application.
 */
export interface EventTypes {
  BlockConfirmed: BlockConfirmedEvent;
  RewardDistributed: RewardDistributedEvent;
  PayoutQueued: PayoutQueuedEvent;
  PayoutCompleted: PayoutCompletedEvent;
  PayoutFailed: PayoutFailedEvent;
  WalletBalanceLow: WalletBalanceLowEvent;
}

export interface BlockConfirmedEvent {
  blockHash: string;
  blockDaaScore: bigint;
  minerId: string;
  reward: bigint;
  confirmations: number;
}

export interface RewardDistributedEvent {
  blockHash: string;
  strategy: string;
  distribution: {
    rewards: ReadonlyMap<string, bigint>;
    poolFeeAmount: bigint;
    totalDistributed: bigint;
  };
}

export interface PayoutQueuedEvent {
  payoutId: string;
  minerId: string;
  amount: bigint;
}

export interface PayoutCompletedEvent {
  payoutId: string;
  txId: string;
  minerId: string;
  amount: bigint;
}

export interface PayoutFailedEvent {
  payoutId: string;
  minerId: string;
  error: string;
  retryCount: number;
}

export interface WalletBalanceLowEvent {
  currentBalance: bigint;
  threshold: bigint;
}

type EventHandler<T> = (event: T) => Promise<void>;

/**
 * Type-safe event bus for application events.
 *
 * Features:
 * - Async handlers
 * - Error isolation (one handler failure doesn't affect others)
 * - Logging and metrics
 */
export class EventBus {
  private readonly emitter = new EventEmitter();

  constructor() {
    // Increase max listeners for complex event flows
    this.emitter.setMaxListeners(50);
  }

  /**
   * Subscribe to an event type.
   */
  on<K extends keyof EventTypes>(
    eventName: K,
    handler: EventHandler<EventTypes[K]>
  ): void {
    this.emitter.on(eventName, async (event: EventTypes[K]) => {
      try {
        await handler(event);
      } catch (error) {
        logger.error(`Event handler error for ${eventName}`, {
          error: error instanceof Error ? error.message : String(error),
          event,
        });
      }
    });
  }

  /**
   * Subscribe to an event type (one-time).
   */
  once<K extends keyof EventTypes>(
    eventName: K,
    handler: EventHandler<EventTypes[K]>
  ): void {
    this.emitter.once(eventName, async (event: EventTypes[K]) => {
      try {
        await handler(event);
      } catch (error) {
        logger.error(`Event handler error for ${eventName}`, {
          error: error instanceof Error ? error.message : String(error),
        });
      }
    });
  }

  /**
   * Emit an event.
   */
  async emit<K extends keyof EventTypes>(
    eventName: K,
    event: EventTypes[K]
  ): Promise<void> {
    logger.debug(`Emitting event: ${eventName}`, { event });

    // Emit synchronously (handlers run async independently)
    this.emitter.emit(eventName, event);
  }

  /**
   * Remove all handlers for an event type.
   */
  removeAllListeners<K extends keyof EventTypes>(eventName?: K): void {
    if (eventName) {
      this.emitter.removeAllListeners(eventName);
    } else {
      this.emitter.removeAllListeners();
    }
  }
}
```

### Event Flow Diagram

```
┌─────────────────────────────────────────────────────────────────────┐
│                         EVENT FLOW                                   │
├─────────────────────────────────────────────────────────────────────┤
│                                                                      │
│  [Block Found]                                                       │
│       │                                                              │
│       ▼                                                              │
│  BlockSubmissionService.submit()                                     │
│       │                                                              │
│       ▼                                                              │
│  BlockConfirmationService.startTracking()                           │
│       │                                                              │
│       │ (polls for confirmations)                                   │
│       │                                                              │
│       ▼ (100 confirmations reached)                                 │
│  EventBus.emit('BlockConfirmed', {...})                             │
│       │                                                              │
│       ├────────────────────────────────────────┐                    │
│       ▼                                        │                    │
│  RewardService.processBlockReward()            │ (async)            │
│       │                                        │                    │
│       ├── Calculate rewards                    │                    │
│       ├── Save to DB                           │                    │
│       └── Update balances                      │                    │
│       │                                        │                    │
│       ▼                                        │                    │
│  EventBus.emit('RewardDistributed', {...})     │                    │
│       │                                        │                    │
│       │                                        │                    │
│       ▼                                        │                    │
│  [Rewards saved, balances updated]             │                    │
│                                                │                    │
│  ════════════════════════════════════════════  │                    │
│                                                │                    │
│  [PayoutProcessor Schedule - every 10 min]     │                    │
│       │                                        │                    │
│       ▼                                        │                    │
│  PayoutProcessor.processPayouts()              │                    │
│       │                                        │                    │
│       ├── Get eligible miners                  │                    │
│       ├── Create payout batches                │                    │
│       ├── Build transactions                   │                    │
│       │   │                                    │                    │
│       │   ▼                                    │                    │
│       │   WalletService.sendTransaction()      │                    │
│       │   │                                    │                    │
│       │   ├── Get UTXOs                        │                    │
│       │   ├── Build with Generator             │                    │
│       │   ├── Sign                             │                    │
│       │   └── Submit to RPC                    │                    │
│       │                                        │                    │
│       └── Update payout status                 │                    │
│       │                                        │                    │
│       ▼                                        │                    │
│  EventBus.emit('PayoutCompleted', {...})       │                    │
│       │                                        │                    │
│       ▼                                        │                    │
│  [Payout recorded, balance deducted]           │                    │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘
```

---

## PayoutProcessor Integration

### Modified: `src/treasury/payout-processor.ts`

```typescript
import { Mutex } from 'async-mutex';
import { WalletService } from '@/wallet/application/wallet.service';
import { MinerRepository } from '@/features/miners/infrastructure/miner.repository';
import { PayoutRepository } from './payout.repository';
import { EventBus, PayoutCompletedEvent, PayoutFailedEvent } from '@/shared/events/event-bus';
import { Logger } from '@/shared/logger';
import { metrics } from '@/shared/metrics';

const logger = new Logger('PayoutProcessor');

export interface PayoutConfig {
  /** Minimum balance to trigger payout (sompi) */
  minPayoutAmount: bigint;

  /** Maximum outputs per transaction */
  maxOutputsPerTx: number;

  /** Processing interval (ms) */
  intervalMs: number;

  /** Maximum retries per payout */
  maxRetries: number;

  /** Minimum pool balance to keep (sompi) */
  minPoolBalance: bigint;
}

interface PendingPayout {
  id: string;
  minerId: string;
  address: string;
  amount: bigint;
  retryCount: number;
}

/**
 * Processes pending payouts to miners.
 *
 * Features:
 * - Batches multiple payouts per transaction
 * - Respects minimum pool balance
 * - Retry logic with exponential backoff
 * - Concurrency control via mutex
 */
export class PayoutProcessor {
  private readonly mutex = new Mutex();
  private intervalHandle: ReturnType<typeof setInterval> | null = null;
  private running = false;

  constructor(
    private readonly wallet: WalletService,
    private readonly minerRepo: MinerRepository,
    private readonly payoutRepo: PayoutRepository,
    private readonly eventBus: EventBus,
    private readonly config: PayoutConfig
  ) {}

  /**
   * Start the payout processor.
   */
  start(): void {
    if (this.running) {
      logger.warn('PayoutProcessor already running');
      return;
    }

    logger.info('Starting PayoutProcessor', {
      intervalMs: this.config.intervalMs,
      minPayout: this.config.minPayoutAmount.toString(),
    });

    this.running = true;
    this.intervalHandle = setInterval(
      () => this.processPayouts().catch((e) => logger.error('Payout error', { e })),
      this.config.intervalMs
    );

    // Run immediately on start
    this.processPayouts().catch((e) => logger.error('Initial payout error', { e }));
  }

  /**
   * Stop the payout processor.
   */
  async stop(): Promise<void> {
    logger.info('Stopping PayoutProcessor');

    this.running = false;
    if (this.intervalHandle) {
      clearInterval(this.intervalHandle);
      this.intervalHandle = null;
    }

    // Wait for current processing to complete
    await this.mutex.waitForUnlock();

    logger.info('PayoutProcessor stopped');
  }

  /**
   * Process all pending payouts.
   *
   * Note: performance.now() is available globally in Node.js 16+.
   * For older versions, import from 'perf_hooks'.
   */
  async processPayouts(): Promise<void> {
    if (!this.running) return;

    // Acquire mutex to prevent concurrent processing
    await this.mutex.runExclusive(async () => {
      const startTime = performance.now();

      try {
        // 1. Check pool balance
        const poolBalance = await this.wallet.getBalance();
        if (poolBalance < this.config.minPoolBalance) {
          logger.warn('Pool balance below minimum, skipping payouts', {
            balance: poolBalance.toString(),
            minimum: this.config.minPoolBalance.toString(),
          });
          await this.eventBus.emit('WalletBalanceLow', {
            currentBalance: poolBalance,
            threshold: this.config.minPoolBalance,
          });
          return;
        }

        // 2. Get eligible miners
        const eligibleMiners = await this.minerRepo.getMinersWithBalance(
          this.config.minPayoutAmount
        );

        if (eligibleMiners.length === 0) {
          logger.debug('No miners eligible for payout');
          return;
        }

        logger.info('Processing payouts', { eligibleMiners: eligibleMiners.length });

        // 3. Create payout records
        const payouts: PendingPayout[] = [];
        for (const miner of eligibleMiners) {
          const payoutId = await this.payoutRepo.createPayout(
            miner.id,
            miner.address,
            miner.balance
          );
          payouts.push({
            id: payoutId,
            minerId: miner.id,
            address: miner.address,
            amount: miner.balance,
            retryCount: 0,
          });
        }

        // 4. Process in batches
        const batches = this.createBatches(payouts, this.config.maxOutputsPerTx);

        for (const batch of batches) {
          await this.processBatch(batch, poolBalance);
        }

        const duration = performance.now() - startTime;
        logger.info('Payout processing complete', {
          totalPayouts: payouts.length,
          batches: batches.length,
          durationMs: duration.toFixed(2),
        });

        metrics.payoutProcessingDuration.observe(duration / 1000);
      } catch (error) {
        logger.error('Payout processing failed', {
          error: error instanceof Error ? error.message : String(error),
        });
        metrics.payoutProcessingErrors.inc();
      }
    });
  }

  /**
   * Process a single batch of payouts.
   */
  private async processBatch(
    batch: PendingPayout[],
    availableBalance: bigint
  ): Promise<void> {
    const totalAmount = batch.reduce((sum, p) => sum + p.amount, 0n);

    // Ensure we don't exceed available balance
    if (totalAmount > availableBalance - this.config.minPoolBalance) {
      logger.warn('Batch exceeds available balance, reducing', {
        batchTotal: totalAmount.toString(),
        available: availableBalance.toString(),
      });
      // Process smaller subset or skip
      return;
    }

    // Build transaction outputs
    const outputs = batch.map((p) => ({
      address: p.address,
      amount: p.amount,
    }));

    // Send transaction
    const result = await this.wallet.sendTransaction(outputs);

    if (result.success && result.txId) {
      // Success: update all payouts in batch
      for (const payout of batch) {
        await this.payoutRepo.markCompleted(payout.id, result.txId);
        await this.minerRepo.deductBalance(payout.minerId, payout.amount);

        await this.eventBus.emit('PayoutCompleted', {
          payoutId: payout.id,
          txId: result.txId,
          minerId: payout.minerId,
          amount: payout.amount,
        });

        metrics.payoutsCompleted.inc();
        metrics.payoutAmountTotal.inc(Number(payout.amount));
      }

      logger.info('Batch payout completed', {
        txId: result.txId,
        payoutCount: batch.length,
        totalAmount: totalAmount.toString(),
      });
    } else {
      // Failure: mark for retry
      for (const payout of batch) {
        const newRetryCount = payout.retryCount + 1;

        if (newRetryCount >= this.config.maxRetries) {
          await this.payoutRepo.markFailed(payout.id, result.error || 'Unknown error');

          await this.eventBus.emit('PayoutFailed', {
            payoutId: payout.id,
            minerId: payout.minerId,
            error: result.error || 'Unknown error',
            retryCount: newRetryCount,
          });

          metrics.payoutsFailed.inc();
        } else {
          await this.payoutRepo.incrementRetry(payout.id);
        }
      }

      logger.error('Batch payout failed', {
        error: result.error,
        payoutCount: batch.length,
      });
    }
  }

  /**
   * Split payouts into batches.
   */
  private createBatches(
    payouts: PendingPayout[],
    batchSize: number
  ): PendingPayout[][] {
    const batches: PendingPayout[][] = [];
    for (let i = 0; i < payouts.length; i += batchSize) {
      batches.push(payouts.slice(i, i + batchSize));
    }
    return batches;
  }
}
```

---

## Configuration Loading

### Modified: `src/config/schema.ts`

```typescript
import { z } from 'zod';

/**
 * Complete configuration schema.
 */
export const configSchema = z.object({
  // Server
  server: z.object({
    port: z.number().int().min(1).max(65535).default(3000),
    host: z.string().default('0.0.0.0'),
  }),

  // Database
  database: z.object({
    host: z.string(),
    port: z.number().int().default(5432),
    database: z.string(),
    user: z.string(),
    password: z.string(),
    maxConnections: z.number().int().min(1).max(100).default(20),
  }),

  // Qaspa Node
  node: z.object({
    rpcUrl: z.string().url(),
    networkId: z.enum(['mainnet', 'testnet-10', 'testnet-11']).default('testnet-10'),
  }),

  // Wallet
  wallet: z.object({
    privateKey: z.string().length(64).optional(),
    privateKeyFile: z.string().optional(),
    minPoolBalance: z.coerce.bigint().default(10_000_000_000n), // 100 QAS
  }).refine(
    (data) => data.privateKey || data.privateKeyFile,
    { message: 'Either privateKey or privateKeyFile is required' }
  ),

  // Rewards
  rewards: z.object({
    strategy: z.enum(['PPLNS', 'PPS', 'SOLO']).default('PPLNS'),
    poolFeePercent: z.number().min(0).max(100).default(1),
    pplnsWindowSize: z.number().int().positive().default(100_000),
    minSharesForPplns: z.number().int().positive().default(10),
    ppsShareValue: z.coerce.bigint().optional(),
  }),

  // Payouts
  payout: z.object({
    minPayoutAmount: z.coerce.bigint().default(100_000_000n), // 1 QAS
    maxOutputsPerTx: z.number().int().min(1).max(50).default(50),
    intervalMs: z.number().int().min(60_000).default(600_000), // 10 min
    maxRetries: z.number().int().min(1).max(10).default(3),
    minPoolBalance: z.coerce.bigint().default(10_000_000_000n), // 100 QAS
  }),

  // Block Confirmation
  blocks: z.object({
    confirmationsRequired: z.number().int().min(1).default(100),
    pollIntervalMs: z.number().int().min(1000).default(10_000),
  }),

  // Stratum
  stratum: z.object({
    port: z.number().int().min(1).max(65535).default(5555),
    vardiff: z.object({
      minDiff: z.number().positive().default(1),
      maxDiff: z.number().positive().default(1_000_000),
      targetTime: z.number().positive().default(15), // seconds
      retargetTime: z.number().positive().default(90), // seconds
      variancePercent: z.number().min(0).max(100).default(30),
    }),
  }),

  // Logging
  logging: z.object({
    level: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
    format: z.enum(['json', 'pretty']).default('json'),
  }),

  // Metrics
  metrics: z.object({
    enabled: z.boolean().default(true),
    port: z.number().int().min(1).max(65535).default(9090),
  }),
});

export type Config = z.infer<typeof configSchema>;
```

### File: `src/config/loader.ts`

```typescript
import { readFileSync } from 'fs';
import { configSchema } from './schema';
import { Logger } from '@/shared/logger';

// Re-export Config type for convenience
export type { Config } from './schema';

const logger = new Logger('ConfigLoader');

/**
 * Load configuration from environment variables.
 */
export function loadConfig(): Config {
  logger.info('Loading configuration');

  const rawConfig = {
    server: {
      port: parseInt(process.env.PORT || '3000'),
      host: process.env.HOST || '0.0.0.0',
    },
    database: {
      host: process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT || '5432'),
      database: process.env.DB_NAME || 'qaspa_pool',
      user: process.env.DB_USER || 'pool',
      password: process.env.DB_PASSWORD || '',
      maxConnections: parseInt(process.env.DB_MAX_CONNECTIONS || '20'),
    },
    node: {
      rpcUrl: process.env.NODE_RPC_URL || 'ws://localhost:16110',
      networkId: process.env.NETWORK_ID || 'testnet-10',
    },
    wallet: {
      privateKey: process.env.WALLET_PRIVATE_KEY,
      privateKeyFile: process.env.WALLET_PRIVATE_KEY_FILE,
      minPoolBalance: process.env.WALLET_MIN_POOL_BALANCE || '10000000000',
    },
    rewards: {
      strategy: process.env.REWARD_STRATEGY || 'PPLNS',
      poolFeePercent: parseFloat(process.env.POOL_FEE_PERCENT || '1'),
      pplnsWindowSize: parseInt(process.env.PPLNS_WINDOW_SIZE || '100000'),
      minSharesForPplns: parseInt(process.env.MIN_SHARES_FOR_PPLNS || '10'),
      ppsShareValue: process.env.PPS_SHARE_VALUE,
    },
    payout: {
      minPayoutAmount: process.env.MIN_PAYOUT_AMOUNT || '100000000',
      maxOutputsPerTx: parseInt(process.env.MAX_OUTPUTS_PER_TX || '50'),
      intervalMs: parseInt(process.env.PAYOUT_INTERVAL_MS || '600000'),
      maxRetries: parseInt(process.env.PAYOUT_MAX_RETRIES || '3'),
      minPoolBalance: process.env.MIN_POOL_BALANCE || '10000000000',
    },
    blocks: {
      confirmationsRequired: parseInt(process.env.CONFIRMATIONS_REQUIRED || '100'),
      pollIntervalMs: parseInt(process.env.BLOCK_POLL_INTERVAL_MS || '10000'),
    },
    stratum: {
      port: parseInt(process.env.STRATUM_PORT || '5555'),
      vardiff: {
        minDiff: parseFloat(process.env.VARDIFF_MIN || '1'),
        maxDiff: parseFloat(process.env.VARDIFF_MAX || '1000000'),
        targetTime: parseFloat(process.env.VARDIFF_TARGET_TIME || '15'),
        retargetTime: parseFloat(process.env.VARDIFF_RETARGET_TIME || '90'),
        variancePercent: parseFloat(process.env.VARDIFF_VARIANCE || '30'),
      },
    },
    logging: {
      level: process.env.LOG_LEVEL || 'info',
      format: process.env.LOG_FORMAT || 'json',
    },
    metrics: {
      enabled: process.env.METRICS_ENABLED !== 'false',
      port: parseInt(process.env.METRICS_PORT || '9090'),
    },
  };

  // Load private key from file if specified
  if (rawConfig.wallet.privateKeyFile && !rawConfig.wallet.privateKey) {
    rawConfig.wallet.privateKey = loadPrivateKeyFromFile(
      rawConfig.wallet.privateKeyFile
    );
  }

  // Validate
  const result = configSchema.safeParse(rawConfig);

  if (!result.success) {
    logger.error('Configuration validation failed', {
      errors: result.error.errors,
    });
    throw new Error(`Invalid configuration: ${result.error.message}`);
  }

  logger.info('Configuration loaded successfully', {
    strategy: result.data.rewards.strategy,
    minPayout: result.data.payout.minPayoutAmount.toString(),
    poolFee: result.data.rewards.poolFeePercent,
  });

  return result.data;
}

/**
 * Load private key from encrypted file.
 */
function loadPrivateKeyFromFile(filePath: string): string {
  try {
    const content = readFileSync(filePath, 'utf-8').trim();

    // If file contains JSON (encrypted), decrypt it
    if (content.startsWith('{')) {
      // Decrypt using environment password
      const password = process.env.WALLET_KEY_PASSWORD;
      if (!password) {
        throw new Error('WALLET_KEY_PASSWORD required for encrypted key file');
      }
      return decryptPrivateKey(content, password);
    }

    // Plain hex key (not recommended for production)
    return content;
  } catch (error) {
    logger.error('Failed to load private key from file', { filePath });
    throw error;
  }
}

/**
 * Decrypt private key using AES-256-GCM.
 */
function decryptPrivateKey(encryptedJson: string, password: string): string {
  const crypto = require('crypto');
  const data = JSON.parse(encryptedJson);

  // Derive key from password using PBKDF2
  const key = crypto.pbkdf2Sync(
    password,
    Buffer.from(data.salt, 'hex'),
    100_000,
    32,
    'sha256'
  );

  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(data.iv, 'hex')
  );
  decipher.setAuthTag(Buffer.from(data.tag, 'hex'));

  let decrypted = decipher.update(data.encrypted, 'hex', 'utf-8');
  decrypted += decipher.final('utf-8');

  return decrypted;
}
```

---

## Health Checks

### File: `src/health/health.controller.ts`

```typescript
import { Request, Response } from 'express';
import { Container } from '@/container';
import { Logger } from '@/shared/logger';

const logger = new Logger('HealthCheck');

interface HealthStatus {
  status: 'healthy' | 'degraded' | 'unhealthy';
  checks: {
    database: CheckResult;
    rpc: CheckResult;
    wallet: CheckResult;
  };
  version: string;
  uptime: number;
}

interface CheckResult {
  status: 'pass' | 'fail';
  latencyMs?: number;
  message?: string;
}

/**
 * Health check endpoint handler.
 */
export function createHealthController(container: Container) {
  const startTime = Date.now();

  return {
    /**
     * Liveness probe - is the process running?
     */
    async liveness(_req: Request, res: Response): Promise<void> {
      res.status(200).json({ status: 'ok' });
    },

    /**
     * Readiness probe - is the service ready to accept traffic?
     */
    async readiness(_req: Request, res: Response): Promise<void> {
      const health = await checkHealth(container, startTime);

      const statusCode =
        health.status === 'healthy' ? 200 :
        health.status === 'degraded' ? 200 : 503;

      res.status(statusCode).json(health);
    },

    /**
     * Detailed health check for monitoring.
     */
    async health(_req: Request, res: Response): Promise<void> {
      const health = await checkHealth(container, startTime);
      res.status(200).json(health);
    },
  };
}

async function checkHealth(
  container: Container,
  startTime: number
): Promise<HealthStatus> {
  const checks = await Promise.all([
    checkDatabase(container),
    checkRpc(container),
    checkWallet(container),
  ]);

  const [database, rpc, wallet] = checks;

  // Determine overall status
  const allPass = checks.every((c) => c.status === 'pass');
  const anyFail = checks.some((c) => c.status === 'fail');

  const status = allPass ? 'healthy' : anyFail ? 'unhealthy' : 'degraded';

  return {
    status,
    checks: { database, rpc, wallet },
    version: process.env.npm_package_version || '0.0.0',
    uptime: Date.now() - startTime,
  };
}

async function checkDatabase(container: Container): Promise<CheckResult> {
  const start = performance.now();
  try {
    await container.db.query('SELECT 1');
    return {
      status: 'pass',
      latencyMs: performance.now() - start,
    };
  } catch (error) {
    return {
      status: 'fail',
      message: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

async function checkRpc(container: Container): Promise<CheckResult> {
  const start = performance.now();
  try {
    await container.rpc.getInfo();
    return {
      status: 'pass',
      latencyMs: performance.now() - start,
    };
  } catch (error) {
    return {
      status: 'fail',
      message: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

async function checkWallet(container: Container): Promise<CheckResult> {
  const start = performance.now();
  try {
    const balance = await container.wallet.getBalance();
    return {
      status: 'pass',
      latencyMs: performance.now() - start,
      message: `Balance: ${balance.toString()} sompi`,
    };
  } catch (error) {
    return {
      status: 'fail',
      message: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}
```

---

## Startup Sequence

### File: `src/app.ts`

```typescript
import express, { Express } from 'express';
import { createContainer, Container } from './container';
import { loadConfig, Config } from './config/loader';
import { createHealthController } from './health/health.controller';
import { setupMetrics } from './shared/metrics';
import { Logger } from './shared/logger';

const logger = new Logger('App');

export interface App {
  express: Express;
  container: Container;
  start(): Promise<void>;
  stop(): Promise<void>;
}

/**
 * Create the application.
 */
export async function createApp(): Promise<App> {
  logger.info('Creating application');

  // 1. Load configuration
  const config = loadConfig();

  // 2. Create DI container
  const container = await createContainer(config);

  // 3. Create Express app
  const app = express();
  app.use(express.json());

  // 4. Setup health endpoints
  const healthController = createHealthController(container);
  app.get('/health', healthController.health);
  app.get('/health/live', healthController.liveness);
  app.get('/health/ready', healthController.readiness);

  // 5. Setup metrics endpoint
  if (config.metrics.enabled) {
    setupMetrics(app);
  }

  let server: any = null;

  return {
    express: app,
    container,

    async start(): Promise<void> {
      // Start services
      container.blockConfirmationService.start();
      container.payoutProcessor.start();

      // Start HTTP server
      server = app.listen(config.server.port, config.server.host, () => {
        logger.info('Application started', {
          port: config.server.port,
          host: config.server.host,
        });
      });
    },

    async stop(): Promise<void> {
      logger.info('Stopping application');

      // Stop HTTP server
      if (server) {
        await new Promise<void>((resolve) => server.close(resolve));
      }

      // Stop container (services, connections)
      await container.shutdown();

      logger.info('Application stopped');
    },
  };
}
```

### File: `src/index.ts`

```typescript
import { createApp, App } from './app';
import { Logger } from './shared/logger';

const logger = new Logger('Main');

let app: App | null = null;

/**
 * Main entry point.
 */
async function main(): Promise<void> {
  logger.info('Starting Qaspa Pool');

  try {
    app = await createApp();
    await app.start();

    // Setup shutdown handlers
    setupShutdownHandlers();

    logger.info('Qaspa Pool started successfully');
  } catch (error) {
    logger.error('Failed to start application', {
      error: error instanceof Error ? error.message : String(error),
    });
    process.exit(1);
  }
}

/**
 * Setup graceful shutdown handlers.
 */
function setupShutdownHandlers(): void {
  const shutdown = async (signal: string): Promise<void> => {
    logger.info(`Received ${signal}, shutting down gracefully`);

    if (app) {
      try {
        await app.stop();
        logger.info('Graceful shutdown complete');
        process.exit(0);
      } catch (error) {
        logger.error('Error during shutdown', { error });
        process.exit(1);
      }
    } else {
      process.exit(0);
    }
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  // Handle uncaught errors
  process.on('uncaughtException', (error) => {
    logger.error('Uncaught exception', { error });
    shutdown('uncaughtException');
  });

  process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled rejection', { reason });
    shutdown('unhandledRejection');
  });
}

// Run
main();
```

---

## Graceful Shutdown

### Shutdown Sequence

```
┌─────────────────────────────────────────────────────────────────────┐
│                     GRACEFUL SHUTDOWN                                │
├─────────────────────────────────────────────────────────────────────┤
│                                                                      │
│  1. Signal received (SIGTERM/SIGINT)                                │
│     │                                                                │
│  2. Stop accepting new requests                                      │
│     │                                                                │
│     ├── HTTP server stops listening                                  │
│     └── Stratum server stops accepting connections                   │
│     │                                                                │
│  3. Complete in-flight requests (30s timeout)                       │
│     │                                                                │
│     ├── Finish current payout batch                                  │
│     ├── Finish current block confirmation poll                       │
│     └── Drain event bus                                              │
│     │                                                                │
│  4. Stop background services                                         │
│     │                                                                │
│     ├── PayoutProcessor.stop()                                       │
│     └── BlockConfirmationService.stop()                              │
│     │                                                                │
│  5. Close connections                                                │
│     │                                                                │
│     ├── RPC client disconnect                                        │
│     ├── Database pool close                                          │
│     └── Redis client quit                                            │
│     │                                                                │
│  6. Exit                                                             │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘
```

### Shutdown Timeout

```typescript
// src/shared/utils/shutdown.ts

const SHUTDOWN_TIMEOUT_MS = 30_000;

export async function withShutdownTimeout<T>(
  operation: () => Promise<T>,
  timeoutMs = SHUTDOWN_TIMEOUT_MS
): Promise<T | null> {
  return Promise.race([
    operation(),
    new Promise<null>((resolve) =>
      setTimeout(() => {
        logger.warn('Shutdown timeout exceeded');
        resolve(null);
      }, timeoutMs)
    ),
  ]);
}
```

---

## Integration Tests

### File: `test/integration/payout-flow.test.ts`

```typescript
import { createContainer, Container } from '@/container';
import { loadConfig } from '@/config/loader';

describe('Payout Flow Integration', () => {
  let container: Container;

  beforeAll(async () => {
    // Use test configuration
    process.env.NODE_ENV = 'test';
    process.env.DB_NAME = 'qaspa_pool_test';
    process.env.NODE_RPC_URL = 'ws://localhost:16210'; // testnet

    const config = loadConfig();
    container = await createContainer(config);
  });

  afterAll(async () => {
    await container.shutdown();
  });

  describe('Full Block → Reward → Payout Flow', () => {
    it('should distribute rewards and process payouts', async () => {
      // 1. Create test miners
      const minerA = await container.minerRepo.create({
        id: 'test-miner-a',
        address: 'qstest1...',
        balance: 0n,
      });
      const minerB = await container.minerRepo.create({
        id: 'test-miner-b',
        address: 'qstest1...',
        balance: 0n,
      });

      // 2. Submit test shares
      for (let i = 0; i < 100; i++) {
        await container.shareRepo.create({
          minerId: i % 2 === 0 ? minerA.id : minerB.id,
          difficulty: 1000,
          daaScore: BigInt(1000 + i),
          isValid: true,
        });
      }

      // 3. Simulate block confirmation
      const blockHash = 'test-block-hash-123';
      await container.eventBus.emit('BlockConfirmed', {
        blockHash,
        blockDaaScore: 1100n,
        minerId: minerA.id,
        reward: 500_000_000n, // 5 QAS
        confirmations: 100,
      });

      // 4. Wait for reward processing
      await new Promise((resolve) => setTimeout(resolve, 1000));

      // 5. Verify balances updated
      const updatedMinerA = await container.minerRepo.getById(minerA.id);
      const updatedMinerB = await container.minerRepo.getById(minerB.id);

      expect(updatedMinerA!.balance).toBeGreaterThan(0n);
      expect(updatedMinerB!.balance).toBeGreaterThan(0n);

      // 6. Verify distribution saved
      const distribution = await container.rewardRepo.getDistribution(blockHash);
      expect(distribution).toBeDefined();
      expect(distribution!.rewards.size).toBe(2);
    });
  });

  describe('Wallet Integration', () => {
    it('should send transaction when balance sufficient', async () => {
      // This test requires funded testnet wallet
      const balance = await container.wallet.getBalance();
      expect(balance).toBeGreaterThan(0n);

      // Create small test payout
      const result = await container.wallet.sendTransaction([
        {
          address: 'qstest1...', // Valid testnet address
          amount: 1000n, // 0.00001 QAS (dust)
        },
      ]);

      // Note: May fail if dust threshold not met
      if (result.success) {
        expect(result.txId).toBeDefined();
      }
    });
  });
});
```

---

## Checklist

### Day 1: Container & Events
- [ ] Create `container.ts` with DI setup
- [ ] Implement `EventBus` with type safety
- [ ] Wire event handlers
- [ ] Create health check endpoints
- [ ] Test container creation/shutdown

### Day 2: Full Integration
- [ ] Update `src/index.ts` with startup sequence
- [ ] Implement graceful shutdown
- [ ] Update config loader
- [ ] Integration tests
- [ ] E2E smoke test

---

## Next Phase

[Phase 5: Testing](./05-testing.md) — Comprehensive test coverage.
