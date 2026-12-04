# Iteration 8: Testing

## Цель
Обновить тестовую инфраструктуру для работы с Prisma.

## Принципы

- **Mock Repositories** — через interfaces, не через Prisma напрямую
- **In-Memory Repositories** — для unit тестов
- **Test Database** — отдельная PostgreSQL для E2E
- **Prisma Test Utils** — helper функции для тестов

## Задачи

### 8.1 Test Database Setup

**Файл:** `test/setup/prisma-test-client.ts`

```typescript
import { PrismaClient } from '@prisma/client';
import { execSync } from 'child_process';

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ||
  'postgresql://postgres:postgres@localhost:5432/qaspa_pool_test';

let prismaClient: PrismaClient | null = null;

export async function getTestPrismaClient(): Promise<PrismaClient> {
  if (!prismaClient) {
    prismaClient = new PrismaClient({
      datasources: {
        db: { url: TEST_DATABASE_URL },
      },
      log: ['error'],
    });

    await prismaClient.$connect();
  }

  return prismaClient;
}

export async function resetTestDatabase(): Promise<void> {
  const client = await getTestPrismaClient();

  // Truncate all tables in correct order (respecting FK constraints)
  await client.$executeRaw`TRUNCATE TABLE rewards, payouts, shares, workers, blocks, pool_stats, miners RESTART IDENTITY CASCADE`;
}

export async function disconnectTestDatabase(): Promise<void> {
  if (prismaClient) {
    await prismaClient.$disconnect();
    prismaClient = null;
  }
}

export async function setupTestDatabase(): Promise<void> {
  // Run migrations on test database
  try {
    execSync('npx prisma migrate deploy', {
      env: {
        ...process.env,
        DATABASE_URL: TEST_DATABASE_URL,
      },
      stdio: 'pipe',
    });
  } catch (error: any) {
    throw new Error(`Failed to run migrations: ${error.stderr?.toString() || error.message}`);
  }
}
```

### 8.2 In-Memory Repositories (Unit Tests)

**Файл:** `test/mocks/in-memory-block.repository.ts`

```typescript
import type { IBlockRepository } from '../../src/features/blocks/domain/repositories/block.repository.interface';
import type { Block } from '../../src/features/blocks/domain/entities/block.entity';

export class InMemoryBlockRepository implements IBlockRepository {
  private blocks: Map<number, Block> = new Map();
  private idCounter = 1;

  async findById(id: number): Promise<Block | null> {
    return this.blocks.get(id) ?? null;
  }

  async findByHash(hash: string): Promise<Block | null> {
    for (const block of this.blocks.values()) {
      if (block.getBlockHash() === hash) {
        return block;
      }
    }
    return null;
  }

  async findPendingBlocks(): Promise<Block[]> {
    return Array.from(this.blocks.values()).filter(
      (b) => b.getStatusString() === 'PENDING'
    );
  }

  async save(block: Block): Promise<boolean> {
    // AggregateRoot has public getter `id`
    const blockId = block.id;
    if (!blockId) return false;

    const existing = this.blocks.get(blockId);
    if (!existing) return false;

    // Simulate optimistic locking
    const newStatus = block.getStatusString();
    const isPendingToFinal =
      newStatus === 'CONFIRMED' ||
      newStatus === 'ORPHANED' ||
      newStatus === 'REJECTED';

    if (isPendingToFinal) {
      if (existing.getStatusString() !== 'PENDING') {
        return false; // Already processed
      }
    }

    this.blocks.set(blockId, block);
    return true;
  }

  async countPending(): Promise<number> {
    return (await this.findPendingBlocks()).length;
  }

  // Test helpers - creates block with assigned ID
  async insert(block: Block): Promise<Block> {
    // For testing: we create a new block with the correct id
    // In real tests, use factory with explicit id
    const id = block.id || this.idCounter++;
    this.blocks.set(id, block);
    return block;
  }

  clear(): void {
    this.blocks.clear();
    this.idCounter = 1;
  }

  getAll(): Block[] {
    return Array.from(this.blocks.values());
  }
}
```

**Файл:** `test/mocks/in-memory-miner.repository.ts`

```typescript
import type { IMinerRepository } from '../../src/features/miners/domain/repositories/miner.repository.interface';
import type { Miner } from '../../src/features/miners/domain/entities/miner.entity';

export class InMemoryMinerRepository implements IMinerRepository {
  private miners: Map<string, Miner> = new Map();
  private idCounter = 1;

  async findById(id: number): Promise<Miner | null> {
    for (const miner of this.miners.values()) {
      // AggregateRoot has public getter `id`
      if (miner.id === id) {
        return miner;
      }
    }
    return null;
  }

  async findByMinerId(minerId: string): Promise<Miner | null> {
    return this.miners.get(minerId) ?? null;
  }

  async findAll(options?: { limit?: number; offset?: number }): Promise<Miner[]> {
    let miners = Array.from(this.miners.values());
    if (options?.offset) {
      miners = miners.slice(options.offset);
    }
    if (options?.limit) {
      miners = miners.slice(0, options.limit);
    }
    return miners;
  }

  async findWithPositiveBalance(minAmount: bigint): Promise<Miner[]> {
    return Array.from(this.miners.values()).filter(
      (m) => m.getBalance() >= minAmount
    );
  }

  async save(miner: Miner): Promise<void> {
    this.miners.set(miner.getMinerId(), miner);
  }

  async create(miner: Miner): Promise<Miner> {
    // For testing: use the miner's id or assign new one
    // In real tests, factories should provide id
    this.miners.set(miner.getMinerId(), miner);
    return miner;
  }

  async incrementBalance(minerId: string, amount: bigint): Promise<void> {
    const miner = this.miners.get(minerId);
    if (miner) {
      miner.addBalance(amount);
    }
  }

  async count(): Promise<number> {
    return this.miners.size;
  }

  async countActive(thresholdMs: number): Promise<number> {
    // Simplified for tests
    return this.miners.size;
  }

  clear(): void {
    this.miners.clear();
    this.idCounter = 1;
  }
}
```

### 8.3 Test Factories

**Файл:** `test/factories/block.factory.ts`

```typescript
import { Block } from '../../src/features/blocks/domain/entities/block.entity';
import { BlockStatusVO } from '../../src/features/blocks/domain/value-objects/block-status.vo';

export interface BlockFactoryOptions {
  id?: number;
  blockHash?: string;
  daaScore?: bigint;
  minerId?: string;
  workerName?: string;
  rewardAmount?: bigint;
  status?: 'PENDING' | 'CONFIRMED' | 'ORPHANED' | 'REJECTED';
}

let blockCounter = 0;

export function createBlock(options: BlockFactoryOptions = {}): Block {
  blockCounter++;

  return new Block({
    id: options.id ?? blockCounter,
    blockHash: options.blockHash ?? `test_block_${blockCounter}`,
    daaScore: options.daaScore ?? BigInt(1000000 + blockCounter),
    blueScore: null,
    minerId: options.minerId ?? `miner_${blockCounter}`,
    workerName: options.workerName ?? 'worker1',
    rewardAmount: options.rewardAmount ?? 50000000000n,
    feeAmount: 500000000n,
    status: BlockStatusVO.fromString(options.status ?? 'PENDING'),
    confirmationCount: 0,
    maturityDaaScore: null,
    foundAt: new Date(),
    confirmedAt: null,
    errorMessage: null,
  });
}

export function resetBlockFactory(): void {
  blockCounter = 0;
}
```

**Файл:** `test/factories/miner.factory.ts`

```typescript
import { Miner } from '../../src/features/miners/domain/entities/miner.entity';
import { StealthAddressVO } from '../../src/features/miners/domain/value-objects/stealth-address.vo';

export interface MinerFactoryOptions {
  id?: number;
  minerId?: string;
  balance?: bigint;
  totalPaid?: bigint;
  withStealth?: boolean;
}

let minerCounter = 0;

export function createMiner(options: MinerFactoryOptions = {}): Miner {
  minerCounter++;

  const stealthAddress = options.withStealth
    ? StealthAddressVO.create(
        'a'.repeat(64),
        'b'.repeat(64)
      )
    : null;

  return new Miner({
    id: options.id ?? minerCounter,
    minerId: options.minerId ?? `miner_${minerCounter}`,
    stealthAddress,
    balance: options.balance ?? 0n,
    totalPaid: options.totalPaid ?? 0n,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
}

export function resetMinerFactory(): void {
  minerCounter = 0;
}
```

### 8.4 Updated E2E Test Harness

**Файл:** `test/e2e/devnet/harness/prisma-test-harness.ts`

```typescript
import { PrismaClient } from '@prisma/client';
import {
  getTestPrismaClient,
  resetTestDatabase,
} from '../../../setup/prisma-test-client';
import { MockNetworkAdapter, MockEventCollector } from '../../../mocks';
import { DomainEventEmitter } from '../../../../src/core/events/event-emitter';
import { PrismaBlockRepository } from '../../../../src/features/blocks/infrastructure/repositories/prisma-block.repository';
import { PrismaMinerRepository } from '../../../../src/features/miners/infrastructure/repositories/prisma-miner.repository';
import { PrismaShareRepository } from '../../../../src/features/rewards/infrastructure/repositories/prisma-share.repository';
import { PrismaRewardRepository } from '../../../../src/features/rewards/infrastructure/repositories/prisma-reward.repository';
import { BlockConfirmationService } from '../../../../src/features/blocks/domain/services/block-confirmation.service';
import { RewardService } from '../../../../src/features/rewards/application/reward.service';
import { OnBlockConfirmedRewardHandler } from '../../../../src/features/rewards/application/handlers/on-block-confirmed.handler';
import type { RewardsConfig } from '../../../../src/config/schema';

export interface PrismaHarnessConfig {
  confirmationsRequired?: number;
  poolFeePercent?: number;
  pplnsWindowSize?: number;
  minSharesForPplns?: number;
}

export class PrismaTestHarness {
  readonly network: MockNetworkAdapter;
  readonly eventEmitter: DomainEventEmitter;
  readonly eventCollector: MockEventCollector;
  readonly blockRepository: PrismaBlockRepository;
  readonly minerRepository: PrismaMinerRepository;
  readonly shareRepository: PrismaShareRepository;
  readonly rewardRepository: PrismaRewardRepository;
  readonly blockConfirmationService: BlockConfirmationService;
  readonly rewardService: RewardService;

  private prisma: PrismaClient;

  private constructor(
    prisma: PrismaClient,
    network: MockNetworkAdapter,
    eventEmitter: DomainEventEmitter,
    eventCollector: MockEventCollector,
    blockRepository: PrismaBlockRepository,
    minerRepository: PrismaMinerRepository,
    shareRepository: PrismaShareRepository,
    rewardRepository: PrismaRewardRepository,
    blockConfirmationService: BlockConfirmationService,
    rewardService: RewardService
  ) {
    this.prisma = prisma;
    this.network = network;
    this.eventEmitter = eventEmitter;
    this.eventCollector = eventCollector;
    this.blockRepository = blockRepository;
    this.minerRepository = minerRepository;
    this.shareRepository = shareRepository;
    this.rewardRepository = rewardRepository;
    this.blockConfirmationService = blockConfirmationService;
    this.rewardService = rewardService;
  }

  static async create(config: PrismaHarnessConfig = {}): Promise<PrismaTestHarness> {
    const prisma = await getTestPrismaClient();

    // Reset database
    await resetTestDatabase();

    // Create mocks
    const network = new MockNetworkAdapter();
    const eventEmitter = new DomainEventEmitter();
    const eventCollector = new MockEventCollector();

    // Subscribe collector
    eventEmitter.on('block.confirmed', eventCollector.createHandler());
    eventEmitter.on('block.orphaned', eventCollector.createHandler());
    eventEmitter.on('reward.distributed', eventCollector.createHandler());

    // Create repositories
    const blockRepository = new PrismaBlockRepository();
    const minerRepository = new PrismaMinerRepository();
    const shareRepository = new PrismaShareRepository();
    const rewardRepository = new PrismaRewardRepository();

    // Create services
    const blockConfirmationService = new BlockConfirmationService(
      blockRepository,
      network,
      eventEmitter,
      {
        confirmationsRequired: config.confirmationsRequired ?? 10,
        batchSize: 50,
      }
    );

    const rewardsConfig: RewardsConfig = {
      strategy: 'PPLNS',
      poolFeePercent: config.poolFeePercent ?? 1,
      pplnsWindowSize: config.pplnsWindowSize ?? 1000,
      minSharesForPplns: config.minSharesForPplns ?? 10,
    };

    // ... create RewardService with strategy factory

    const rewardService = {} as RewardService; // Placeholder

    // Register handlers
    const rewardHandler = new OnBlockConfirmedRewardHandler(rewardService);
    eventEmitter.on('block.confirmed', rewardHandler);

    return new PrismaTestHarness(
      prisma,
      network,
      eventEmitter,
      eventCollector,
      blockRepository,
      minerRepository,
      shareRepository,
      rewardRepository,
      blockConfirmationService,
      rewardService
    );
  }

  async cleanup(): Promise<void> {
    await resetTestDatabase();
    this.eventCollector.clear();
    this.network.reset();
  }

  // Helper methods for tests
  async insertMiner(minerId: string, balance = 0n): Promise<void> {
    await this.prisma.miner.create({
      data: {
        minerId,
        balance: balance.toString(),
        totalPaid: '0',
      },
    });
  }

  async insertBlock(data: {
    blockHash: string;
    minerId: string;
    rewardAmount: bigint;
    daaScore: bigint;
  }): Promise<number> {
    const block = await this.prisma.block.create({
      data: {
        blockHash: data.blockHash,
        minerId: data.minerId,
        rewardAmount: data.rewardAmount.toString(),
        daaScore: data.daaScore.toString(),
        feeAmount: '0',
        status: 'PENDING',
        confirmationCount: 0,
      },
    });
    return block.id;
  }

  async getMinerBalance(minerId: string): Promise<bigint> {
    const miner = await this.prisma.miner.findUnique({
      where: { minerId },
    });
    return miner ? BigInt(miner.balance.toString()) : 0n;
  }

  async getBlockStatus(blockHash: string): Promise<string | null> {
    const block = await this.prisma.block.findUnique({
      where: { blockHash },
    });
    return block?.status ?? null;
  }
}
```

### 8.5 Vitest Configuration

**Файл:** `test/vitest.config.ts`

```typescript
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['**/*.test.ts'],
    setupFiles: ['./setup/global-setup.ts'],
    testTimeout: 30000,
    hookTimeout: 30000,
    pool: 'forks', // Isolate tests
    poolOptions: {
      forks: {
        singleFork: true, // Share database connection
      },
    },
  },
});
```

**Файл:** `test/setup/global-setup.ts`

```typescript
import { beforeAll, afterAll, beforeEach } from 'vitest';
import {
  setupTestDatabase,
  disconnectTestDatabase,
  resetTestDatabase,
} from './prisma-test-client';

beforeAll(async () => {
  await setupTestDatabase();
});

afterAll(async () => {
  await disconnectTestDatabase();
});

beforeEach(async () => {
  await resetTestDatabase();
});
```

## Файлы для создания

```
test/
├── setup/
│   ├── prisma-test-client.ts
│   └── global-setup.ts
├── mocks/
│   ├── in-memory-block.repository.ts
│   ├── in-memory-miner.repository.ts
│   ├── in-memory-share.repository.ts
│   └── index.ts
├── factories/
│   ├── block.factory.ts
│   ├── miner.factory.ts
│   ├── share.factory.ts
│   └── index.ts
├── e2e/
│   └── devnet/
│       └── harness/
│           └── prisma-test-harness.ts
└── vitest.config.ts
```

## Критерии завершения

- [ ] Test database setup и teardown
- [ ] In-memory repositories для unit тестов
- [ ] Test factories для всех entities
- [ ] PrismaTestHarness для E2E
- [ ] Все существующие тесты адаптированы
- [ ] 66+ тестов проходят
- [ ] CI/CD конфигурация обновлена
- [ ] Test coverage отчёт
