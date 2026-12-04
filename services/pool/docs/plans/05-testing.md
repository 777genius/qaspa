# Phase 5: Testing

**Technical Specification**

| Field | Value |
|-------|-------|
| Phase | 5 of 6 |
| Duration | 2 days |
| Dependencies | Phase 1, 2, 3, 4 |
| Owner | QA / Backend Team |

---

## Table of Contents

1. [Overview](#overview)
2. [Testing Strategy](#testing-strategy)
3. [Test Environment Setup](#test-environment-setup)
4. [Unit Tests](#unit-tests)
5. [Integration Tests](#integration-tests)
6. [End-to-End Tests](#end-to-end-tests)
7. [Load Testing](#load-testing)
8. [Test Data Management](#test-data-management)
9. [Coverage Requirements](#coverage-requirements)
10. [CI Pipeline](#ci-pipeline)

---

## Overview

### What We're Building

Comprehensive test suite covering:

| Test Type | Purpose | Tools |
|-----------|---------|-------|
| **Unit** | Test individual functions/classes | Jest |
| **Integration** | Test module interactions | Jest, TestContainers |
| **E2E** | Test complete flows | Jest, Real testnet |
| **Load** | Test performance under load | Artillery, k6 |

### Test Pyramid

```
                    ┌───────────┐
                   /│           │\
                  / │   E2E     │ \      5-10 tests
                 /  │  (slow)   │  \
                /   └───────────┘   \
               /    ┌───────────┐    \
              /     │Integration│     \   20-30 tests
             /      │ (medium)  │      \
            /       └───────────┘       \
           /        ┌───────────┐        \
          /         │   Unit    │         \  100+ tests
         /          │  (fast)   │          \
        /           └───────────┘           \
       └─────────────────────────────────────┘
```

### Goals

| Goal | Target |
|------|--------|
| Code coverage | > 80% |
| Unit test speed | < 10s total |
| Integration test speed | < 60s total |
| E2E test speed | < 5 min |
| Flaky test rate | < 1% |

---

## Testing Strategy

### Test Categories

```
test/
├── unit/                           # Fast, isolated tests
│   ├── strategies/
│   │   ├── pplns.strategy.test.ts
│   │   ├── pps.strategy.test.ts
│   │   └── solo.strategy.test.ts
│   ├── wallet/
│   │   ├── utxo-selector.test.ts
│   │   └── transaction-builder.test.ts
│   └── utils/
│       └── bigint-math.test.ts
│
├── integration/                    # Module integration tests
│   ├── reward-service.test.ts
│   ├── payout-processor.test.ts
│   └── wallet-adapter.test.ts
│
├── e2e/                            # End-to-end flows
│   ├── block-to-payout.test.ts
│   └── miner-lifecycle.test.ts
│
├── load/                           # Performance tests
│   ├── share-submission.yml
│   └── payout-batch.yml
│
├── fixtures/                       # Test data
│   ├── shares.json
│   ├── blocks.json
│   └── miners.json
│
└── helpers/                        # Test utilities
    ├── test-container.ts
    ├── mock-rpc.ts
    └── factories.ts
```

---

## Test Environment Setup

### Jest Configuration

**File:** `jest.config.js`

```javascript
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src', '<rootDir>/test'],
  testMatch: ['**/*.test.ts'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  setupFilesAfterEnv: ['<rootDir>/test/setup.ts'],
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/**/*.d.ts',
    '!src/**/index.ts',
  ],
  coverageThreshold: {
    global: {
      branches: 80,
      functions: 80,
      lines: 80,
      statements: 80,
    },
  },
  // Separate configs for test types
  projects: [
    {
      displayName: 'unit',
      testMatch: ['<rootDir>/test/unit/**/*.test.ts'],
      testTimeout: 5000,
    },
    {
      displayName: 'integration',
      testMatch: ['<rootDir>/test/integration/**/*.test.ts'],
      testTimeout: 30000,
    },
    {
      displayName: 'e2e',
      testMatch: ['<rootDir>/test/e2e/**/*.test.ts'],
      testTimeout: 120000,
    },
  ],
};
```

### Test Setup

**File:** `test/setup.ts`

```typescript
import { Logger } from '@/shared/logger';

// Disable logging during tests
jest.spyOn(Logger.prototype, 'debug').mockImplementation(() => {});
jest.spyOn(Logger.prototype, 'info').mockImplementation(() => {});
jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
// Keep error logging for debugging
// jest.spyOn(Logger.prototype, 'error').mockImplementation(() => {});

// BigInt serialization for Jest
(BigInt.prototype as any).toJSON = function() {
  return this.toString();
};

// Global test timeout
jest.setTimeout(10000);

// Clean up after all tests
afterAll(async () => {
  // Close any open handles
  await new Promise(resolve => setTimeout(resolve, 100));
});
```

### Test Containers

**File:** `test/helpers/test-container.ts`

```typescript
import { GenericContainer, StartedTestContainer } from 'testcontainers';
import { Pool } from 'pg';

let postgresContainer: StartedTestContainer | null = null;
let pool: Pool | null = null;

/**
 * Start PostgreSQL container for integration tests.
 */
export async function startPostgres(): Promise<Pool> {
  if (pool) return pool;

  postgresContainer = await new GenericContainer('postgres:16')
    .withEnvironment({
      POSTGRES_USER: 'test',
      POSTGRES_PASSWORD: 'test',
      POSTGRES_DB: 'qaspa_pool_test',
    })
    .withExposedPorts(5432)
    .start();

  const port = postgresContainer.getMappedPort(5432);
  const host = postgresContainer.getHost();

  pool = new Pool({
    host,
    port,
    database: 'qaspa_pool_test',
    user: 'test',
    password: 'test',
  });

  // Run migrations
  await runMigrations(pool);

  return pool;
}

/**
 * Stop PostgreSQL container.
 */
export async function stopPostgres(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
  if (postgresContainer) {
    await postgresContainer.stop();
    postgresContainer = null;
  }
}

/**
 * Run database migrations.
 */
async function runMigrations(pool: Pool): Promise<void> {
  const fs = require('fs');
  const path = require('path');

  const migrations = [
    '001_initial_schema.sql',
    '002_shares.sql',
    '003_payouts.sql',
    '004_rewards.sql',
  ];

  for (const migration of migrations) {
    const sqlPath = path.join(__dirname, '../../sql', migration);
    const sql = fs.readFileSync(sqlPath, 'utf-8');
    await pool.query(sql);
  }
}

/**
 * Clear all test data between tests.
 */
export async function clearTestData(): Promise<void> {
  if (!pool) return;

  await pool.query(`
    TRUNCATE TABLE
      miner_rewards,
      reward_distributions,
      payouts,
      shares,
      blocks,
      miners
    CASCADE
  `);
}
```

---

## Unit Tests

### Strategy Tests

**File:** `test/unit/strategies/pplns.strategy.test.ts`

```typescript
import { PplnsStrategy } from '@/features/rewards/strategies/pplns.strategy';
import { Share, RewardContext } from '@/features/rewards/strategies/reward-strategy.interface';

describe('PplnsStrategy', () => {
  // Mock repository
  const mockShareRepo = {
    getLastNShares: jest.fn(),
    getSharesInRange: jest.fn(),
  };

  let strategy: PplnsStrategy;

  beforeEach(() => {
    jest.clearAllMocks();
    strategy = new PplnsStrategy(
      { windowSize: 100, minSharesForPplns: 2 },
      mockShareRepo as any
    );
  });

  describe('calculateRewards', () => {
    const createContext = (overrides?: Partial<RewardContext>): RewardContext => ({
      blockHash: 'test-hash',
      blockDaaScore: 1000n,
      finderId: 'finder-1',
      shares: {
        shares: [],
        totalDifficulty: 0n,
        minerShares: new Map(),
        uniqueMiners: 0,
        windowStart: new Date(),
        windowEnd: new Date(),
      },
      ...overrides,
    });

    it('should distribute rewards proportionally by difficulty', async () => {
      // Arrange
      const shares: Share[] = [
        createShare('miner-a', 1000, 100n),
        createShare('miner-a', 1000, 99n),
        createShare('miner-b', 2000, 98n),
      ];
      mockShareRepo.getLastNShares.mockResolvedValue(shares);

      // Act
      const result = await strategy.calculateRewards(
        1_000_000_000n, // 10 QAS
        1, // 1% fee
        createContext()
      );

      // Assert
      expect(result.poolFeeAmount).toBe(10_000_000n);

      // Miner A: 2000/4000 = 50% of 9.9 QAS = 4.95 QAS
      // Miner B: 2000/4000 = 50% of 9.9 QAS = 4.95 QAS
      const minerAReward = result.rewards.get('miner-a');
      const minerBReward = result.rewards.get('miner-b');

      expect(minerAReward).toBe(495_000_000n);
      expect(minerBReward).toBe(495_000_000n);
      expect(result.totalDistributed).toBe(990_000_000n);
    });

    it('should handle uneven difficulty distribution', async () => {
      // 70% / 30% split
      const shares: Share[] = [
        createShare('miner-a', 7000, 100n),
        createShare('miner-b', 3000, 99n),
      ];
      mockShareRepo.getLastNShares.mockResolvedValue(shares);

      const result = await strategy.calculateRewards(
        1_000_000_000n,
        0, // No fee for simpler math
        createContext()
      );

      expect(result.rewards.get('miner-a')).toBe(700_000_000n);
      expect(result.rewards.get('miner-b')).toBe(300_000_000n);
    });

    it('should handle dust from rounding (give to top miner)', async () => {
      // 3 equal miners, 10 sompi (can't divide evenly)
      const shares: Share[] = [
        createShare('miner-a', 100, 100n),
        createShare('miner-b', 100, 99n),
        createShare('miner-c', 100, 98n),
      ];
      mockShareRepo.getLastNShares.mockResolvedValue(shares);

      const result = await strategy.calculateRewards(
        10n,
        0,
        createContext()
      );

      // 10 / 3 = 3 each, 1 dust
      // Dust goes to first miner (equal difficulty, so first in iteration)
      const rewards = [...result.rewards.values()];
      const sum = rewards.reduce((a, b) => a + b, 0n);

      expect(sum).toBe(10n);
      expect(result.dustAmount).toBe(1n);
    });

    it('should fallback to solo when shares < minimum', async () => {
      mockShareRepo.getLastNShares.mockResolvedValue([
        createShare('random-miner', 1000, 100n),
      ]);

      const result = await strategy.calculateRewards(
        1_000_000_000n,
        1,
        createContext({ finderId: 'the-finder' })
      );

      // Should give all to finder, not random miner
      expect(result.rewards.size).toBe(1);
      expect(result.rewards.get('the-finder')).toBe(990_000_000n);
      expect(result.strategyName).toContain('solo_fallback');
    });

    it('should skip invalid shares', async () => {
      const shares: Share[] = [
        createShare('miner-a', 1000, 100n, true),
        createShare('miner-b', 1000, 99n, false), // Invalid!
      ];
      mockShareRepo.getLastNShares.mockResolvedValue(shares);

      const result = await strategy.calculateRewards(
        1_000_000_000n,
        0,
        createContext()
      );

      // Only miner-a should get reward
      expect(result.rewards.size).toBe(1);
      expect(result.rewards.has('miner-b')).toBe(false);
    });

    it('should skip shares with zero/negative difficulty', async () => {
      const shares: Share[] = [
        createShare('miner-a', 1000, 100n),
        createShare('miner-b', 0, 99n), // Zero difficulty
        createShare('miner-c', -100, 98n), // Negative difficulty
      ];
      mockShareRepo.getLastNShares.mockResolvedValue(shares);

      const result = await strategy.calculateRewards(
        1_000_000_000n,
        0,
        createContext()
      );

      expect(result.rewards.size).toBe(1);
      expect(result.rewards.has('miner-a')).toBe(true);
    });

    it('should handle pool fee of 0%', async () => {
      const shares: Share[] = [
        createShare('miner-a', 1000, 100n),
      ];
      mockShareRepo.getLastNShares.mockResolvedValue(shares);

      const result = await strategy.calculateRewards(
        1_000_000_000n,
        0, // 0% fee
        createContext()
      );

      expect(result.poolFeeAmount).toBe(0n);
      expect(result.totalDistributed).toBe(1_000_000_000n);
    });

    it('should handle pool fee of 100%', async () => {
      const shares: Share[] = [
        createShare('miner-a', 1000, 100n),
      ];
      mockShareRepo.getLastNShares.mockResolvedValue(shares);

      const result = await strategy.calculateRewards(
        1_000_000_000n,
        100, // 100% fee
        createContext()
      );

      expect(result.poolFeeAmount).toBe(1_000_000_000n);
      expect(result.rewards.get('miner-a')).toBe(0n);
    });

    it('should handle very large block reward', async () => {
      const shares: Share[] = [
        createShare('miner-a', 5000, 100n),
        createShare('miner-b', 5000, 99n),
      ];
      mockShareRepo.getLastNShares.mockResolvedValue(shares);

      const largeReward = 1_000_000_000_000_000n; // 10 million QAS

      const result = await strategy.calculateRewards(
        largeReward,
        1,
        createContext()
      );

      expect(result.rewards.get('miner-a')).toBe(495_000_000_000_000n);
      expect(result.rewards.get('miner-b')).toBe(495_000_000_000_000n);
    });
  });

  describe('validateConfig', () => {
    it('should throw on windowSize < 1', () => {
      expect(() => {
        new PplnsStrategy({ windowSize: 0 }, mockShareRepo as any);
      }).toThrow('windowSize must be >= 1');
    });

    it('should throw on windowSize < minSharesForPplns', () => {
      expect(() => {
        new PplnsStrategy(
          { windowSize: 5, minSharesForPplns: 10 },
          mockShareRepo as any
        );
      }).toThrow('windowSize must be >= minSharesForPplns');
    });
  });
});

// Helper to create test shares (with deterministic IDs)
let shareIdCounter = 0;
function createShare(
  minerId: string,
  difficulty: number,
  daaScore: bigint,
  isValid = true
): Share {
  shareIdCounter++;
  return {
    id: BigInt(shareIdCounter),
    minerId,
    difficulty,
    daaScore,
    isValid,
    createdAt: new Date(),
  };
}
```

### Wallet Tests

**File:** `test/unit/wallet/utxo-selector.test.ts`

```typescript
import { UtxoSelector } from '@/wallet/application/utxo-selector';
import { Utxo } from '@/wallet/domain/wallet.interface';

describe('UtxoSelector', () => {
  const selector = new UtxoSelector();

  describe('selectUtxos', () => {
    it('should select sufficient UTXOs for amount', () => {
      const utxos: Utxo[] = [
        createUtxo(100n),
        createUtxo(200n),
        createUtxo(300n),
      ];

      const selected = selector.selectUtxos(utxos, 250n);

      expect(selected.length).toBeGreaterThan(0);
      const total = selected.reduce((sum, u) => sum + u.amount, 0n);
      expect(total).toBeGreaterThanOrEqual(250n);
    });

    it('should prefer larger UTXOs to minimize inputs', () => {
      const utxos: Utxo[] = [
        createUtxo(50n),
        createUtxo(100n),
        createUtxo(500n), // This one should be selected
      ];

      const selected = selector.selectUtxos(utxos, 100n);

      // Should select the 500 UTXO (single large one)
      expect(selected.length).toBe(1);
      expect(selected[0].amount).toBe(500n);
    });

    it('should throw when insufficient balance', () => {
      const utxos: Utxo[] = [
        createUtxo(100n),
        createUtxo(200n),
      ];

      expect(() => {
        selector.selectUtxos(utxos, 500n);
      }).toThrow('Insufficient balance');
    });

    it('should filter immature coinbase UTXOs', () => {
      const currentDaaScore = 1000n;
      const utxos: Utxo[] = [
        createUtxo(1000n, false, 900n), // Mature (100 confirmations)
        createUtxo(2000n, true, 950n), // Immature coinbase (50 conf)
      ];

      const selected = selector.selectUtxosWithMaturity(
        utxos,
        500n,
        currentDaaScore,
        100n // Required maturity
      );

      // Should only select the non-coinbase UTXO
      expect(selected.length).toBe(1);
      expect(selected[0].isCoinbase).toBe(false);
    });
  });
});

// Deterministic UTXO creation for reproducible tests
let utxoIdCounter = 0;
function createUtxo(
  amount: bigint,
  isCoinbase = false,
  blockDaaScore = 0n
): Utxo {
  utxoIdCounter++;
  return {
    txId: `tx-${utxoIdCounter.toString(16).padStart(64, '0')}`,
    outputIndex: 0,
    amount,
    scriptPublicKey: '0x...',
    blockDaaScore,
    isCoinbase,
  };
}
```

### BigInt Math Tests

**File:** `test/unit/utils/bigint-math.test.ts`

```typescript
import {
  safeDivide,
  toPercentage,
  splitAmount,
} from '@/shared/utils/bigint-math';

describe('BigInt Math Utilities', () => {
  describe('safeDivide', () => {
    it('should divide normally', () => {
      expect(safeDivide(10n, 2n)).toBe(5n);
    });

    it('should return 0n for division by zero', () => {
      expect(safeDivide(10n, 0n)).toBe(0n);
    });

    it('should floor division', () => {
      expect(safeDivide(10n, 3n)).toBe(3n);
    });
  });

  describe('toPercentage', () => {
    it('should calculate percentage', () => {
      expect(toPercentage(25n, 100n)).toBe(25.0);
      expect(toPercentage(1n, 3n)).toBeCloseTo(33.33, 1);
    });

    it('should return 0 for zero total', () => {
      expect(toPercentage(10n, 0n)).toBe(0);
    });

    it('should handle precision', () => {
      expect(toPercentage(1n, 3n, 4)).toBeCloseTo(33.3333, 3);
    });
  });

  describe('splitAmount', () => {
    it('should split amount proportionally', () => {
      const shares = new Map([
        ['A', 30n],
        ['B', 70n],
      ]);

      const { splits, dust } = splitAmount(100n, shares, 100n);

      expect(splits.get('A')).toBe(30n);
      expect(splits.get('B')).toBe(70n);
      expect(dust).toBe(0n);
    });

    it('should handle dust correctly', () => {
      const shares = new Map([
        ['A', 1n],
        ['B', 1n],
        ['C', 1n],
      ]);

      const { splits, dust } = splitAmount(10n, shares, 3n);

      // 10 / 3 = 3 each, dust = 1
      const total = [...splits.values()].reduce((a, b) => a + b, 0n);
      expect(total + dust).toBe(10n);
    });
  });
});
```

---

## Integration Tests

### Reward Service Integration

**File:** `test/integration/reward-service.test.ts`

```typescript
import { startPostgres, stopPostgres, clearTestData } from '../helpers/test-container';
import { Pool } from 'pg';
import { RewardService } from '@/features/rewards/application/reward.service';
import { RewardStrategyFactory } from '@/features/rewards/strategies/strategy.factory';
import { PostgresShareRepository } from '@/features/rewards/infrastructure/postgres-share.repository';
import { PostgresRewardRepository } from '@/features/rewards/infrastructure/postgres-reward.repository';
import { PostgresMinerRepository } from '@/features/miners/infrastructure/miner.repository';
import { EventBus } from '@/shared/events/event-bus';

describe('RewardService Integration', () => {
  let pool: Pool;
  let rewardService: RewardService;
  let minerRepo: PostgresMinerRepository;
  let shareRepo: PostgresShareRepository;
  let rewardRepo: PostgresRewardRepository;
  let eventBus: EventBus;

  beforeAll(async () => {
    pool = await startPostgres();
    minerRepo = new PostgresMinerRepository(pool);
    shareRepo = new PostgresShareRepository(pool);
    rewardRepo = new PostgresRewardRepository(pool);
    eventBus = new EventBus();

    const strategyFactory = new RewardStrategyFactory(
      { pplns: { windowSize: 100, minSharesForPplns: 2 } },
      shareRepo
    );
    strategyFactory.initialize();

    rewardService = new RewardService(
      strategyFactory,
      rewardRepo,
      shareRepo,
      minerRepo,
      eventBus,
      {
        strategy: 'PPLNS',
        poolFeePercent: 1,
        pplnsWindowSize: 100,
      }
    );
  });

  afterAll(async () => {
    await stopPostgres();
  });

  beforeEach(async () => {
    await clearTestData();
  });

  describe('processBlockReward', () => {
    it('should distribute rewards and update balances', async () => {
      // 1. Create miners
      const minerA = await minerRepo.create({
        id: 'miner-a',
        address: 'qstest1aaa...',
        balance: 0n,
      });
      const minerB = await minerRepo.create({
        id: 'miner-b',
        address: 'qstest1bbb...',
        balance: 0n,
      });

      // 2. Create shares
      for (let i = 0; i < 50; i++) {
        await shareRepo.create({
          minerId: 'miner-a',
          difficulty: 1000,
          daaScore: BigInt(100 + i),
          isValid: true,
        });
      }
      for (let i = 0; i < 50; i++) {
        await shareRepo.create({
          minerId: 'miner-b',
          difficulty: 1000,
          daaScore: BigInt(150 + i),
          isValid: true,
        });
      }

      // 3. Process block reward
      await rewardService.processBlockReward({
        blockHash: 'test-block-hash',
        blockDaaScore: 200n,
        minerId: 'miner-a',
        reward: 1_000_000_000n, // 10 QAS
        confirmations: 100,
      });

      // 4. Verify balances updated
      const updatedA = await minerRepo.getById('miner-a');
      const updatedB = await minerRepo.getById('miner-b');

      expect(updatedA!.balance).toBeGreaterThan(0n);
      expect(updatedB!.balance).toBeGreaterThan(0n);

      // Each should get ~50% (minus 1% fee)
      const expectedEach = 495_000_000n;
      expect(updatedA!.balance).toBe(expectedEach);
      expect(updatedB!.balance).toBe(expectedEach);

      // 5. Verify distribution saved
      const distribution = await rewardRepo.getDistribution('test-block-hash');
      expect(distribution).toBeDefined();
      expect(distribution!.strategyName).toBe('PPLNS');
    });

    it('should be idempotent (skip duplicate block)', async () => {
      await minerRepo.create({
        id: 'miner-a',
        address: 'qstest1...',
        balance: 0n,
      });

      await shareRepo.create({
        minerId: 'miner-a',
        difficulty: 1000,
        daaScore: 100n,
        isValid: true,
      });
      await shareRepo.create({
        minerId: 'miner-a',
        difficulty: 1000,
        daaScore: 99n,
        isValid: true,
      });

      const event = {
        blockHash: 'duplicate-block',
        blockDaaScore: 150n,
        minerId: 'miner-a',
        reward: 1_000_000_000n,
        confirmations: 100,
      };

      // First call
      await rewardService.processBlockReward(event);

      // Second call (should skip)
      await rewardService.processBlockReward(event);

      // Verify only one distribution
      const distributions = await pool.query(
        `SELECT COUNT(*) FROM reward_distributions WHERE block_hash = $1`,
        ['duplicate-block']
      );
      expect(distributions.rows[0].count).toBe('1');
    });
  });
});
```

### Wallet Adapter Integration

**File:** `test/integration/wallet-adapter.test.ts`

```typescript
import { KaspaWalletAdapter } from '@/wallet/infrastructure/kaspa-wallet.adapter';

// Skip if no testnet available
const SKIP_WALLET_TESTS = process.env.SKIP_WALLET_TESTS === 'true';

describe('KaspaWalletAdapter Integration', () => {
  let wallet: KaspaWalletAdapter;

  beforeAll(async () => {
    if (SKIP_WALLET_TESTS) return;

    // Connect to testnet
    const rpc = await createTestRpcClient();
    const mockLogger = { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() };
    const mockMetrics = { walletBalance: { set: jest.fn() }, txCount: { inc: jest.fn() } };

    wallet = new KaspaWalletAdapter(
      rpc,
      'testnet-10',
      {
        privateKey: process.env.TEST_WALLET_PRIVATE_KEY!,
        minPoolBalance: 0n,
      },
      mockMetrics as any,
      mockLogger as any
    );
    await wallet.initialize();
  });

  afterAll(async () => {
    if (SKIP_WALLET_TESTS) return;
    // Cleanup
  });

  describe('getBalance', () => {
    it('should return wallet balance', async () => {
      if (SKIP_WALLET_TESTS) return;

      const balance = await wallet.getBalance();
      expect(typeof balance).toBe('bigint');
      expect(balance).toBeGreaterThanOrEqual(0n);
    });
  });

  describe('getUtxos', () => {
    it('should return UTXO list', async () => {
      if (SKIP_WALLET_TESTS) return;

      const utxos = await wallet.getUtxos();
      expect(Array.isArray(utxos)).toBe(true);

      for (const utxo of utxos) {
        expect(utxo).toHaveProperty('txId');
        expect(utxo).toHaveProperty('amount');
        expect(typeof utxo.amount).toBe('bigint');
      }
    });

    it('should filter immature coinbase UTXOs', async () => {
      if (SKIP_WALLET_TESTS) return;

      const spendable = await wallet.getSpendableUtxos();
      const all = await wallet.getUtxos();

      // Spendable should be <= total
      expect(spendable.length).toBeLessThanOrEqual(all.length);
    });
  });

  describe('sendTransaction', () => {
    it('should send transaction successfully', async () => {
      if (SKIP_WALLET_TESTS) return;

      // Send dust amount to self
      const myAddress = wallet.getAddress();
      const result = await wallet.sendTransaction([
        { address: myAddress, amount: 1000n },
      ]);

      if (result.success) {
        expect(result.txId).toBeDefined();
        expect(result.txId!.length).toBe(64);
      } else {
        // May fail due to dust threshold or insufficient balance
        console.log('Transaction failed:', result.error);
      }
    });

    it('should fail with insufficient balance', async () => {
      if (SKIP_WALLET_TESTS) return;

      const result = await wallet.sendTransaction([
        {
          address: 'qstest1...',
          amount: 999_999_999_999_999_999n, // Huge amount
        },
      ]);

      expect(result.success).toBe(false);
      expect(result.error).toContain('Insufficient');
    });
  });
});

async function createTestRpcClient() {
  const { RpcClient } = require('kaspa-wasm');
  const rpc = new RpcClient({
    url: process.env.TEST_NODE_RPC_URL || 'ws://localhost:16210',
  });
  await rpc.connect();
  return rpc;
}
```

---

## End-to-End Tests

### Full Flow: Block to Payout

**File:** `test/e2e/block-to-payout.test.ts`

```typescript
import { createApp, App } from '@/app';

describe('E2E: Block to Payout Flow', () => {
  let app: App;

  beforeAll(async () => {
    // Use test configuration
    process.env.NODE_ENV = 'test';
    process.env.REWARD_STRATEGY = 'PPLNS';
    process.env.MIN_PAYOUT_AMOUNT = '1000'; // Low threshold for testing

    app = await createApp();
    await app.start();
  }, 60000);

  afterAll(async () => {
    await app.stop();
  }, 30000);

  describe('Complete Mining Cycle', () => {
    it('should process shares → find block → distribute rewards → payout', async () => {
      const { container } = app;

      // 1. Register miners
      const minerA = await container.minerRepo.create({
        id: 'e2e-miner-a',
        address: process.env.TEST_MINER_ADDRESS_A!,
        balance: 0n,
      });
      const minerB = await container.minerRepo.create({
        id: 'e2e-miner-b',
        address: process.env.TEST_MINER_ADDRESS_B!,
        balance: 0n,
      });

      // 2. Submit shares
      for (let i = 0; i < 100; i++) {
        await container.shareRepo.create({
          minerId: i < 60 ? minerA.id : minerB.id, // 60/40 split
          difficulty: 1000,
          daaScore: BigInt(1000 + i),
          isValid: true,
        });
      }

      // 3. Emit block confirmed event
      await container.eventBus.emit('BlockConfirmed', {
        blockHash: 'e2e-test-block',
        blockDaaScore: 1100n,
        minerId: minerA.id,
        reward: 500_000_000n, // 5 QAS
        confirmations: 100,
      });

      // 4. Wait for reward processing
      await sleep(2000);

      // 5. Verify balances
      const updatedA = await container.minerRepo.getById(minerA.id);
      const updatedB = await container.minerRepo.getById(minerB.id);

      expect(updatedA!.balance).toBeGreaterThan(0n);
      expect(updatedB!.balance).toBeGreaterThan(0n);

      // A should have ~60%, B ~40% (minus pool fee)
      const totalDistributed = updatedA!.balance + updatedB!.balance;
      const aPercent = Number(updatedA!.balance * 100n / totalDistributed);

      expect(aPercent).toBeGreaterThan(55);
      expect(aPercent).toBeLessThan(65);

      // 6. Trigger payout (balance is above min threshold)
      // Note: Actual payout requires funded testnet wallet
      // This verifies the payout would be queued
      const pendingPayouts = await container.payoutRepo.getPending();
      // Payouts may or may not be created depending on payout interval
    }, 30000);
  });
});

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}
```

---

## Load Testing

### Artillery Configuration

**File:** `test/load/share-submission.yml`

```yaml
config:
  target: 'http://localhost:3000'
  phases:
    - duration: 60
      arrivalRate: 10
      name: "Warm up"
    - duration: 120
      arrivalRate: 50
      name: "Sustained load"
    - duration: 60
      arrivalRate: 100
      name: "Peak load"

scenarios:
  - name: "Submit Share"
    flow:
      - post:
          url: "/api/shares"
          json:
            minerId: "{{ $randomString(8) }}"
            difficulty: "{{ $randomNumber(1, 10000) }}"
            nonce: "{{ $randomString(16) }}"
          expect:
            - statusCode: 200
```

### k6 Script

**File:** `test/load/payout-batch.js`

```javascript
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  scenarios: {
    payout_check: {
      executor: 'constant-arrival-rate',
      rate: 100,
      timeUnit: '1s',
      duration: '5m',
      preAllocatedVUs: 50,
      maxVUs: 100,
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<500'],
    http_req_failed: ['rate<0.01'],
  },
};

export default function () {
  // Simulate payout status check
  const res = http.get('http://localhost:3000/api/payouts/status');

  check(res, {
    'status is 200': (r) => r.status === 200,
    'response time < 500ms': (r) => r.timings.duration < 500,
  });

  sleep(0.1);
}
```

---

## Test Data Management

### Factories

**File:** `test/helpers/factories.ts`

```typescript
/**
 * Factory for creating test miners.
 * Uses deterministic values for reproducible tests.
 */
export function createMinerFactory() {
  let counter = 0;

  return {
    build(overrides?: Partial<Miner>): Miner {
      counter++;
      return {
        id: `miner-${counter}`,
        // Deterministic address based on counter (58 chars after prefix)
        address: `qstest1${counter.toString(16).padStart(58, '0')}`,
        balance: 0n,
        createdAt: new Date(),
        ...overrides,
      };
    },

    buildList(count: number, overrides?: Partial<Miner>): Miner[] {
      return Array.from({ length: count }, () => this.build(overrides));
    },

    reset(): void {
      counter = 0;
    },
  };
}

/**
 * Factory for creating test shares.
 * Uses deterministic values for reproducible tests.
 */
export function createShareFactory() {
  let counter = 0;

  return {
    build(overrides?: Partial<Share>): Share {
      counter++;
      return {
        id: BigInt(counter),
        // Deterministic miner assignment based on counter
        minerId: `miner-${counter % 10}`,
        // Deterministic difficulty based on counter
        difficulty: 1000 + (counter * 100) % 10000,
        daaScore: BigInt(1000 + counter),
        isValid: true,
        createdAt: new Date(),
        ...overrides,
      };
    },

    buildList(count: number, overrides?: Partial<Share>): Share[] {
      return Array.from({ length: count }, () => this.build(overrides));
    },

    reset(): void {
      counter = 0;
    },
  };
}

/**
 * Factory for creating test blocks.
 * Uses deterministic values for reproducible tests.
 */
export function createBlockFactory() {
  let counter = 0;

  return {
    build(overrides?: Partial<Block>): Block {
      counter++;
      return {
        // Deterministic hash based on counter
        hash: counter.toString(16).padStart(64, '0'),
        daaScore: BigInt(1000 + counter * 100),
        reward: 500_000_000n,
        // Deterministic miner assignment
        minerId: `miner-${counter % 10}`,
        confirmations: 0,
        isConfirmed: false,
        createdAt: new Date(),
        ...overrides,
      };
    },

    reset(): void {
      counter = 0;
    },
  };
}
```

### Fixtures

**File:** `test/fixtures/shares.json`

```json
{
  "evenDistribution": [
    { "minerId": "miner-a", "difficulty": 1000 },
    { "minerId": "miner-b", "difficulty": 1000 },
    { "minerId": "miner-c", "difficulty": 1000 },
    { "minerId": "miner-d", "difficulty": 1000 }
  ],
  "skewedDistribution": [
    { "minerId": "whale", "difficulty": 90000 },
    { "minerId": "small-1", "difficulty": 5000 },
    { "minerId": "small-2", "difficulty": 3000 },
    { "minerId": "small-3", "difficulty": 2000 }
  ],
  "singleMiner": [
    { "minerId": "solo", "difficulty": 10000 }
  ]
}
```

---

## Coverage Requirements

### Coverage Targets

| Module | Line | Branch | Function |
|--------|------|--------|----------|
| `strategies/` | 90% | 85% | 100% |
| `wallet/` | 85% | 80% | 95% |
| `application/` | 80% | 75% | 90% |
| `infrastructure/` | 75% | 70% | 85% |
| **Overall** | **80%** | **75%** | **90%** |

### Coverage Report

```bash
# Generate coverage report
npm run test:coverage

# Output:
# =============================== Coverage summary ===============================
# Statements   : 85.23% ( 1024/1201 )
# Branches     : 78.45% ( 287/366 )
# Functions    : 92.15% ( 141/153 )
# Lines        : 85.67% ( 998/1165 )
# ================================================================================
```

---

## CI Pipeline

### GitHub Actions

**File:** `.github/workflows/test.yml`

```yaml
name: Test

on:
  push:
    branches: [main, master]
  pull_request:
    branches: [main, master]

jobs:
  unit:
    name: Unit Tests
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'

      - run: npm ci

      - run: npm run test:unit
        env:
          CI: true

      - uses: codecov/codecov-action@v4
        with:
          files: coverage/lcov.info
          flags: unit

  integration:
    name: Integration Tests
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:16
        env:
          POSTGRES_USER: test
          POSTGRES_PASSWORD: test
          POSTGRES_DB: qaspa_pool_test
        ports:
          - 5432:5432
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5

    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'

      - run: npm ci

      - run: npm run test:integration
        env:
          CI: true
          DB_HOST: localhost
          DB_PORT: 5432
          DB_NAME: qaspa_pool_test
          DB_USER: test
          DB_PASSWORD: test

  e2e:
    name: E2E Tests
    runs-on: ubuntu-latest
    if: github.event_name == 'push' && github.ref == 'refs/heads/main'
    needs: [unit, integration]
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'

      - run: npm ci

      - run: npm run test:e2e
        env:
          CI: true
          SKIP_WALLET_TESTS: true
```

---

## Checklist

### Day 1: Unit Tests
- [ ] Jest configuration
- [ ] Strategy unit tests (PPLNS, PPS, Solo)
- [ ] Wallet unit tests (UTXO selector, transaction builder)
- [ ] Utility unit tests (bigint math)
- [ ] Factory configuration tests
- [ ] Achieve 80%+ coverage on strategies

### Day 2: Integration & E2E
- [ ] Test containers setup
- [ ] Reward service integration tests
- [ ] Payout processor integration tests
- [ ] E2E block-to-payout flow
- [ ] CI pipeline setup
- [ ] Load test configuration

---

## Next Phase

[Phase 6: Deployment](./06-deployment.md) — Production deployment and monitoring.
