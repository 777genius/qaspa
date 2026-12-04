# Iteration 6: Stats Feature (CQRS)

## Цель
Создать read-optimized stats feature с CQRS паттерном.

## Принципы

- **Query Handlers** — отдельные классы для чтения
- **Read Models** — оптимизированные для отображения
- **No Domain Logic** — только агрегация данных
- **Caching** — опционально для высоконагруженных запросов

## Задачи

### 6.1 Read Models (DTOs)

**Файл:** `src/features/stats/application/read-models/pool-stats.read-model.ts`

```typescript
export interface PoolStatsReadModel {
  hashrate: bigint;
  activeMiners: number;
  activeWorkers: number;
  blocksFound24h: number;
  blocksFoundTotal: number;
  pendingBlocks: number;
  totalPaid: bigint;
  lastBlockFoundAt: Date | null;
  networkDifficulty: bigint;
  estimatedBlockTime: number; // seconds
}
```

**Файл:** `src/features/stats/application/read-models/miner-stats.read-model.ts`

```typescript
export interface MinerStatsReadModel {
  minerId: string;
  hashrate: bigint;
  activeWorkers: number;
  balance: bigint;
  totalPaid: bigint;
  blocksFound: number;
  totalRewards: bigint;
  lastShareAt: Date | null;
  efficiency: number; // 0-100%
}

export interface MinerWorkerReadModel {
  workerName: string;
  hashrate: bigint;
  sharesAccepted: number;
  sharesRejected: number;
  lastSeen: Date | null;
  isOnline: boolean;
}
```

**Файл:** `src/features/stats/application/read-models/block-stats.read-model.ts`

```typescript
export interface BlockStatsReadModel {
  id: number;
  blockHash: string;
  daaScore: bigint;
  minerId: string;
  reward: bigint;
  status: string;
  confirmations: number;
  foundAt: Date;
  confirmedAt: Date | null;
}

export interface BlocksListReadModel {
  blocks: BlockStatsReadModel[];
  total: number;
  hasMore: boolean;
}
```

### 6.2 Repository Interface

**Файл:** `src/features/stats/domain/repositories/stats.repository.interface.ts`

```typescript
import type {
  PoolStatsReadModel,
  MinerStatsReadModel,
  MinerWorkerReadModel,
  BlocksListReadModel,
} from '../../application/read-models';

export interface IStatsRepository {
  // Pool stats
  getPoolStats(): Promise<PoolStatsReadModel>;
  getPoolHashrateHistory(hours: number): Promise<Array<{
    timestamp: Date;
    hashrate: bigint;
  }>>;

  // Miner stats
  getMinerStats(minerId: string): Promise<MinerStatsReadModel | null>;
  getMinerWorkers(minerId: string): Promise<MinerWorkerReadModel[]>;
  getMinerHashrateHistory(
    minerId: string,
    hours: number
  ): Promise<Array<{ timestamp: Date; hashrate: bigint }>>;

  // Blocks
  getRecentBlocks(limit: number): Promise<BlocksListReadModel>;
  getMinerBlocks(
    minerId: string,
    options?: { limit?: number; offset?: number }
  ): Promise<BlocksListReadModel>;

  // Leaderboard
  getTopMiners(limit: number): Promise<Array<{
    minerId: string;
    hashrate: bigint;
    blocksFound: number;
  }>>;
}
```

### 6.3 Query Handlers

**Файл:** `src/features/stats/application/queries/get-pool-stats.query.ts`

```typescript
import type { IStatsRepository } from '../../domain/repositories/stats.repository.interface';
import type { PoolStatsReadModel } from '../read-models/pool-stats.read-model';

export class GetPoolStatsQuery {
  constructor(private readonly statsRepo: IStatsRepository) {}

  async execute(): Promise<PoolStatsReadModel> {
    return this.statsRepo.getPoolStats();
  }
}
```

**Файл:** `src/features/stats/application/queries/get-miner-stats.query.ts`

```typescript
import type { IStatsRepository } from '../../domain/repositories/stats.repository.interface';
import type {
  MinerStatsReadModel,
  MinerWorkerReadModel,
} from '../read-models/miner-stats.read-model';

export interface MinerStatsResult {
  stats: MinerStatsReadModel;
  workers: MinerWorkerReadModel[];
}

export class GetMinerStatsQuery {
  constructor(private readonly statsRepo: IStatsRepository) {}

  async execute(minerId: string): Promise<MinerStatsResult | null> {
    const stats = await this.statsRepo.getMinerStats(minerId);
    if (!stats) return null;

    const workers = await this.statsRepo.getMinerWorkers(minerId);

    return { stats, workers };
  }
}
```

**Файл:** `src/features/stats/application/queries/get-blocks.query.ts`

```typescript
import type { IStatsRepository } from '../../domain/repositories/stats.repository.interface';
import type { BlocksListReadModel } from '../read-models/block-stats.read-model';

export interface GetBlocksOptions {
  limit?: number;
  offset?: number;
  minerId?: string;
}

export class GetBlocksQuery {
  constructor(private readonly statsRepo: IStatsRepository) {}

  async execute(options: GetBlocksOptions = {}): Promise<BlocksListReadModel> {
    const limit = options.limit ?? 20;

    if (options.minerId) {
      return this.statsRepo.getMinerBlocks(options.minerId, {
        limit,
        offset: options.offset,
      });
    }

    return this.statsRepo.getRecentBlocks(limit);
  }
}
```

### 6.4 Prisma Stats Repository

**Файл:** `src/features/stats/infrastructure/repositories/prisma-stats.repository.ts`

```typescript
import { prisma, decimalToBigInt } from '../../../../core/infrastructure';
import type { IStatsRepository } from '../../domain/repositories/stats.repository.interface';
import type {
  PoolStatsReadModel,
  MinerStatsReadModel,
  MinerWorkerReadModel,
  BlocksListReadModel,
} from '../../application/read-models';

const WORKER_ONLINE_THRESHOLD_MS = 300000; // 5 minutes

export class PrismaStatsRepository implements IStatsRepository {
  async getPoolStats(): Promise<PoolStatsReadModel> {
    const onlineThreshold = new Date(Date.now() - WORKER_ONLINE_THRESHOLD_MS);
    const last24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const [
      minerCount,
      workerCount,
      blocks24h,
      blocksTotal,
      pendingBlocks,
      totalPaidResult,
      lastBlock,
      hashrateResult,
    ] = await Promise.all([
      // Active miners
      prisma.$queryRaw<[{ count: bigint }]>`
        SELECT COUNT(DISTINCT m.miner_id) as count
        FROM miners m
        JOIN workers w ON w.miner_id = m.miner_id
        WHERE w.last_seen > ${onlineThreshold}
      `,
      // Active workers
      prisma.worker.count({
        where: { lastSeen: { gt: onlineThreshold } },
      }),
      // Blocks 24h
      prisma.block.count({
        where: {
          status: 'CONFIRMED',
          confirmedAt: { gt: last24h },
        },
      }),
      // Blocks total
      prisma.block.count({
        where: { status: 'CONFIRMED' },
      }),
      // Pending blocks
      prisma.block.count({
        where: { status: 'PENDING' },
      }),
      // Total paid
      prisma.$queryRaw<[{ total: string }]>`
        SELECT COALESCE(SUM(amount), 0)::text as total
        FROM payouts
        WHERE status = 'COMPLETED'
      `,
      // Last block
      prisma.block.findFirst({
        where: { status: 'CONFIRMED' },
        orderBy: { confirmedAt: 'desc' },
        select: { confirmedAt: true },
      }),
      // Pool hashrate (sum of all worker hashrates)
      prisma.$queryRaw<[{ hashrate: string }]>`
        SELECT COALESCE(SUM(hashrate), 0)::text as hashrate
        FROM workers
        WHERE last_seen > ${onlineThreshold}
      `,
    ]);

    return {
      hashrate: BigInt(hashrateResult[0].hashrate),
      activeMiners: Number(minerCount[0].count),
      activeWorkers: workerCount,
      blocksFound24h: blocks24h,
      blocksFoundTotal: blocksTotal,
      pendingBlocks: pendingBlocks,
      totalPaid: BigInt(totalPaidResult[0].total),
      lastBlockFoundAt: lastBlock?.confirmedAt ?? null,
      networkDifficulty: 0n, // TODO: from network
      estimatedBlockTime: 0, // TODO: calculate
    };
  }

  async getPoolHashrateHistory(
    hours: number
  ): Promise<Array<{ timestamp: Date; hashrate: bigint }>> {
    const since = new Date(Date.now() - hours * 60 * 60 * 1000);

    const result = await prisma.$queryRaw<
      Array<{ timestamp: Date; hashrate: string }>
    >`
      SELECT
        date_trunc('hour', created_at) as timestamp,
        AVG(hashrate)::text as hashrate
      FROM pool_stats
      WHERE created_at > ${since}
      GROUP BY date_trunc('hour', created_at)
      ORDER BY timestamp ASC
    `;

    return result.map((r) => ({
      timestamp: r.timestamp,
      hashrate: BigInt(r.hashrate.split('.')[0]),
    }));
  }

  async getMinerStats(minerId: string): Promise<MinerStatsReadModel | null> {
    const miner = await prisma.miner.findUnique({
      where: { minerId },
    });

    if (!miner) return null;

    const onlineThreshold = new Date(Date.now() - WORKER_ONLINE_THRESHOLD_MS);

    const [activeWorkers, blocksFound, totalRewards, lastShare, efficiency] =
      await Promise.all([
        prisma.worker.count({
          where: { minerId, lastSeen: { gt: onlineThreshold } },
        }),
        prisma.block.count({
          where: { minerId, status: 'CONFIRMED' },
        }),
        prisma.$queryRaw<[{ total: string }]>`
          SELECT COALESCE(SUM(amount), 0)::text as total
          FROM rewards
          WHERE miner_id = ${minerId}
        `,
        prisma.share.findFirst({
          where: { minerId },
          orderBy: { createdAt: 'desc' },
          select: { createdAt: true },
        }),
        prisma.$queryRaw<[{ accepted: string; rejected: string }]>`
          SELECT
            COALESCE(SUM(shares_accepted), 0)::text as accepted,
            COALESCE(SUM(shares_rejected), 0)::text as rejected
          FROM workers
          WHERE miner_id = ${minerId}
        `,
      ]);

    const accepted = parseInt(efficiency[0].accepted, 10);
    const rejected = parseInt(efficiency[0].rejected, 10);
    const total = accepted + rejected;

    // Get total hashrate from workers
    const hashrateResult = await prisma.$queryRaw<[{ hashrate: string }]>`
      SELECT COALESCE(SUM(hashrate), 0)::text as hashrate
      FROM workers
      WHERE miner_id = ${minerId}
        AND last_seen > ${onlineThreshold}
    `;

    return {
      minerId,
      hashrate: BigInt(hashrateResult[0].hashrate),
      activeWorkers,
      balance: decimalToBigInt(miner.balance),
      totalPaid: decimalToBigInt(miner.totalPaid),
      blocksFound,
      totalRewards: BigInt(totalRewards[0].total),
      lastShareAt: lastShare?.createdAt ?? null,
      efficiency: total > 0 ? (accepted / total) * 100 : 0,
    };
  }

  async getMinerWorkers(minerId: string): Promise<MinerWorkerReadModel[]> {
    const onlineThreshold = new Date(Date.now() - WORKER_ONLINE_THRESHOLD_MS);

    const workers = await prisma.worker.findMany({
      where: { minerId },
      orderBy: { lastSeen: 'desc' },
    });

    return workers.map((w) => ({
      workerName: w.workerName,
      hashrate: decimalToBigInt(w.hashrate),
      sharesAccepted: w.sharesAccepted,
      sharesRejected: w.sharesRejected,
      lastSeen: w.lastSeen,
      isOnline: w.lastSeen ? w.lastSeen > onlineThreshold : false,
    }));
  }

  async getMinerHashrateHistory(
    minerId: string,
    hours: number
  ): Promise<Array<{ timestamp: Date; hashrate: bigint }>> {
    // TODO: Implement with time-series data
    return [];
  }

  async getRecentBlocks(limit: number): Promise<BlocksListReadModel> {
    const [blocks, total] = await Promise.all([
      prisma.block.findMany({
        orderBy: { foundAt: 'desc' },
        take: limit,
      }),
      prisma.block.count(),
    ]);

    return {
      blocks: blocks.map((b) => ({
        id: b.id,
        blockHash: b.blockHash,
        daaScore: decimalToBigInt(b.daaScore),
        minerId: b.minerId,
        reward: decimalToBigInt(b.rewardAmount),
        status: b.status,
        confirmations: b.confirmationCount,
        foundAt: b.foundAt,
        confirmedAt: b.confirmedAt,
      })),
      total,
      hasMore: total > limit,
    };
  }

  async getMinerBlocks(
    minerId: string,
    options?: { limit?: number; offset?: number }
  ): Promise<BlocksListReadModel> {
    const limit = options?.limit ?? 20;
    const offset = options?.offset ?? 0;

    const [blocks, total] = await Promise.all([
      prisma.block.findMany({
        where: { minerId },
        orderBy: { foundAt: 'desc' },
        take: limit,
        skip: offset,
      }),
      prisma.block.count({ where: { minerId } }),
    ]);

    return {
      blocks: blocks.map((b) => ({
        id: b.id,
        blockHash: b.blockHash,
        daaScore: decimalToBigInt(b.daaScore),
        minerId: b.minerId,
        reward: decimalToBigInt(b.rewardAmount),
        status: b.status,
        confirmations: b.confirmationCount,
        foundAt: b.foundAt,
        confirmedAt: b.confirmedAt,
      })),
      total,
      hasMore: offset + limit < total,
    };
  }

  async getTopMiners(
    limit: number
  ): Promise<Array<{ minerId: string; hashrate: bigint; blocksFound: number }>> {
    const onlineThreshold = new Date(Date.now() - WORKER_ONLINE_THRESHOLD_MS);

    const result = await prisma.$queryRaw<
      Array<{ miner_id: string; hashrate: string; blocks_found: string }>
    >`
      SELECT
        m.miner_id,
        COALESCE(SUM(w.hashrate), 0)::text as hashrate,
        COUNT(DISTINCT b.id)::text as blocks_found
      FROM miners m
      LEFT JOIN workers w ON w.miner_id = m.miner_id AND w.last_seen > ${onlineThreshold}
      LEFT JOIN blocks b ON b.miner_id = m.miner_id AND b.status = 'CONFIRMED'
      GROUP BY m.miner_id
      HAVING COALESCE(SUM(w.hashrate), 0) > 0
      ORDER BY hashrate DESC
      LIMIT ${limit}
    `;

    return result.map((r) => ({
      minerId: r.miner_id,
      hashrate: BigInt(r.hashrate),
      blocksFound: parseInt(r.blocks_found, 10),
    }));
  }
}
```

## Файлы для создания

```
src/features/stats/
├── domain/
│   └── repositories/
│       └── stats.repository.interface.ts
├── application/
│   ├── read-models/
│   │   ├── pool-stats.read-model.ts
│   │   ├── miner-stats.read-model.ts
│   │   ├── block-stats.read-model.ts
│   │   └── index.ts
│   └── queries/
│       ├── get-pool-stats.query.ts
│       ├── get-miner-stats.query.ts
│       └── get-blocks.query.ts
├── infrastructure/
│   └── repositories/
│       └── prisma-stats.repository.ts
└── index.ts
```

### 6.5 Feature Index (Factory)

**Файл:** `src/features/stats/index.ts`

```typescript
import { PrismaStatsRepository } from './infrastructure/repositories/prisma-stats.repository';
import { GetPoolStatsQuery } from './application/queries/get-pool-stats.query';
import { GetMinerStatsQuery } from './application/queries/get-miner-stats.query';
import { GetBlocksQuery } from './application/queries/get-blocks.query';
import type { IStatsRepository } from './domain/repositories/stats.repository.interface';

export interface StatsFeature {
  statsRepository: IStatsRepository;
  getPoolStatsQuery: GetPoolStatsQuery;
  getMinerStatsQuery: GetMinerStatsQuery;
  getBlocksQuery: GetBlocksQuery;
}

export function createStatsFeature(): StatsFeature {
  const statsRepository = new PrismaStatsRepository();

  const getPoolStatsQuery = new GetPoolStatsQuery(statsRepository);
  const getMinerStatsQuery = new GetMinerStatsQuery(statsRepository);
  const getBlocksQuery = new GetBlocksQuery(statsRepository);

  return {
    statsRepository,
    getPoolStatsQuery,
    getMinerStatsQuery,
    getBlocksQuery,
  };
}

// Re-export types
export * from './application/read-models/pool-stats.read-model';
export * from './application/read-models/miner-stats.read-model';
export * from './application/read-models/block-stats.read-model';
export * from './domain/repositories/stats.repository.interface';
```

## Критерии завершения

- [ ] Read Models для pool/miner/blocks статистики
- [ ] Query handlers (CQRS read side)
- [ ] PrismaStatsRepository с агрегациями
- [ ] Hashrate history запросы
- [ ] Leaderboard запрос
- [ ] Оптимизированные SQL запросы
- [ ] Unit тесты для queries
