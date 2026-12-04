# Iteration 4: Rewards Feature

## Цель
Рефакторинг rewards feature с сохранением сложной PPLNS логики.

## Текущее состояние

**Ключевые файлы:**
- `src/features/rewards/infrastructure/postgres-share.repository.ts` — сложные SQL запросы
- `src/features/rewards/infrastructure/postgres-reward.repository.ts` — raw SQL
- `src/features/rewards/strategies/` — PPLNS/SOLO стратегии
- Stored procedure: `get_pplns_share_window()` — останется как raw SQL

**ВАЖНО:** Используется существующий `AggregateRoot<TId>` из `src/core/domain/aggregate-root.ts`.

## Задачи

### 4.1 Domain Entities

**Файл:** `src/features/rewards/domain/entities/reward-distribution.entity.ts`

```typescript
import { AggregateRoot } from '../../../../core';
import { MinerReward } from './miner-reward.entity';

export interface RewardDistributionProps {
  id?: number;  // Опционально для новых entities (0 = unsaved)
  blockId: number;
  blockHash: string;
  totalReward: bigint;
  poolFee: bigint;
  minerRewards: MinerReward[];
  strategy: 'PPLNS' | 'SOLO';
  createdAt: Date;
}

export class RewardDistribution extends AggregateRoot<number> {
  private readonly blockId: number;
  private readonly blockHash: string;
  private readonly totalReward: bigint;
  private readonly poolFee: bigint;
  private readonly minerRewards: MinerReward[];
  private readonly strategy: 'PPLNS' | 'SOLO';
  private readonly createdAt: Date;

  constructor(props: RewardDistributionProps) {
    super(props.id ?? 0);  // 0 = unsaved entity
    this.blockId = props.blockId;
    this.blockHash = props.blockHash;
    this.totalReward = props.totalReward;
    this.poolFee = props.poolFee;
    this.minerRewards = props.minerRewards;
    this.strategy = props.strategy;
    this.createdAt = props.createdAt;
  }

  static create(
    blockId: number,
    blockHash: string,
    totalReward: bigint,
    poolFeePercent: number,
    minerShares: Map<string, bigint>,
    strategy: 'PPLNS' | 'SOLO'
  ): RewardDistribution {
    const poolFee = (totalReward * BigInt(poolFeePercent)) / 100n;
    const distributableReward = totalReward - poolFee;

    const minerRewards: MinerReward[] = [];

    if (minerShares.size === 0) {
      // No shares - should not happen in normal flow
      return new RewardDistribution({
        blockId,
        blockHash,
        totalReward,
        poolFee,
        minerRewards: [],
        strategy,
        createdAt: new Date(),
      });
    }

    // Calculate total shares
    let totalShares = 0n;
    for (const shares of minerShares.values()) {
      totalShares += shares;
    }

    // Distribute proportionally
    let distributed = 0n;
    const entries = Array.from(minerShares.entries());

    for (let i = 0; i < entries.length; i++) {
      const [minerId, shares] = entries[i];
      const isLast = i === entries.length - 1;

      let amount: bigint;
      if (isLast) {
        // Last miner gets remainder to avoid dust
        amount = distributableReward - distributed;
      } else {
        amount = (distributableReward * shares) / totalShares;
      }

      if (amount > 0n) {
        minerRewards.push(
          new MinerReward({
            blockId,
            minerId,
            amount,
            sharePercent: Number(shares * 10000n / totalShares) / 100,
          })
        );
        distributed += amount;
      }
    }

    return new RewardDistribution({
      blockId,
      blockHash,
      totalReward,
      poolFee,
      minerRewards,
      strategy,
      createdAt: new Date(),
    });
  }

  // Getters
  getBlockId(): number {
    return this.blockId;
  }

  getBlockHash(): string {
    return this.blockHash;
  }

  getTotalReward(): bigint {
    return this.totalReward;
  }

  getPoolFee(): bigint {
    return this.poolFee;
  }

  getDistributableAmount(): bigint {
    return this.totalReward - this.poolFee;
  }

  getMinerRewards(): readonly MinerReward[] {
    return this.minerRewards;
  }

  getMinerCount(): number {
    return this.minerRewards.length;
  }

  getStrategy(): string {
    return this.strategy;
  }
}
```

**Файл:** `src/features/rewards/domain/entities/miner-reward.entity.ts`

```typescript
export interface MinerRewardProps {
  id?: number;
  blockId: number;
  minerId: string;
  amount: bigint;
  sharePercent: number;
  createdAt?: Date;
}

export class MinerReward {
  readonly id?: number;
  readonly blockId: number;
  readonly minerId: string;
  readonly amount: bigint;
  readonly sharePercent: number;
  readonly createdAt: Date;

  constructor(props: MinerRewardProps) {
    this.id = props.id;
    this.blockId = props.blockId;
    this.minerId = props.minerId;
    this.amount = props.amount;
    this.sharePercent = props.sharePercent;
    this.createdAt = props.createdAt ?? new Date();
  }
}
```

**Файл:** `src/features/rewards/domain/entities/share.entity.ts`

```typescript
export interface ShareProps {
  id?: bigint;  // BIGSERIAL для высокой нагрузки
  minerId: string;
  workerName: string;
  jobId: string;
  nonce: string;
  difficulty: bigint;
  shareDiff: bigint;
  isValid: boolean;
  isBlock: boolean;
  blockDaaScore: bigint;
  createdAt?: Date;
}

export class Share {
  readonly id?: bigint;
  readonly minerId: string;
  readonly workerName: string;
  readonly jobId: string;
  readonly nonce: string;
  readonly difficulty: bigint;
  readonly shareDiff: bigint;
  readonly isValid: boolean;
  readonly isBlock: boolean;
  readonly blockDaaScore: bigint;
  readonly createdAt: Date;

  constructor(props: ShareProps) {
    this.id = props.id;
    this.minerId = props.minerId;
    this.workerName = props.workerName;
    this.jobId = props.jobId;
    this.nonce = props.nonce;
    this.difficulty = props.difficulty;
    this.shareDiff = props.shareDiff;
    this.isValid = props.isValid;
    this.isBlock = props.isBlock;
    this.blockDaaScore = props.blockDaaScore;
    this.createdAt = props.createdAt ?? new Date();
  }

  isValidForPplns(): boolean {
    return this.isValid && this.difficulty > 0n;
  }
}
```

### 4.2 Repository Interfaces

**Файл:** `src/features/rewards/domain/repositories/share.repository.interface.ts`

```typescript
import type { Share } from '../entities/share.entity';

export interface MinerShareStats {
  shareCount: number;
  totalDifficulty: bigint;
}

export interface IShareRepository {
  insert(share: Share): Promise<Share>;
  insertBatch(shares: Share[]): Promise<void>;

  /**
   * Get shares within PPLNS window
   * Uses stored procedure for performance
   */
  getPplnsWindow(
    blockDaaScore: bigint,
    windowSize: number
  ): Promise<Map<string, MinerShareStats>>;

  /**
   * Count total valid shares in window
   */
  countInWindow(blockDaaScore: bigint, windowSize: number): Promise<number>;

  /**
   * Get miner's share count for a period
   */
  getMinerShareCount(
    minerId: string,
    fromDaaScore: bigint,
    toDaaScore: bigint
  ): Promise<number>;

  /**
   * Cleanup old shares (retention)
   */
  deleteOlderThan(daaScore: bigint): Promise<number>;
}
```

**Файл:** `src/features/rewards/domain/repositories/reward.repository.interface.ts`

```typescript
import type { MinerReward } from '../entities/miner-reward.entity';

export interface IRewardRepository {
  insertBatch(rewards: MinerReward[]): Promise<void>;
  findByBlock(blockId: number): Promise<MinerReward[]>;
  findByMiner(
    minerId: string,
    options?: { limit?: number; offset?: number }
  ): Promise<MinerReward[]>;
  getTotalByMiner(minerId: string): Promise<bigint>;
}
```

### 4.3 Prisma Share Repository (с Raw SQL для PPLNS)

**Файл:** `src/features/rewards/infrastructure/repositories/prisma-share.repository.ts`

```typescript
import { PrismaBaseRepository } from '../../../../core/infrastructure';
import type {
  IShareRepository,
  MinerShareStats,
} from '../../domain/repositories/share.repository.interface';
import { Share } from '../../domain/entities/share.entity';
import { ShareMapper } from '../mappers/share.mapper';

export class PrismaShareRepository
  extends PrismaBaseRepository<Share>
  implements IShareRepository
{
  private readonly mapper = new ShareMapper();

  protected get model() {
    return this.prisma.share;
  }

  protected toDomain(record: any): Share {
    return this.mapper.toDomain(record);
  }

  async insert(share: Share): Promise<Share> {
    const record = await this.model.create({
      data: this.mapper.toCreateInput(share),
    });
    return this.toDomain(record);
  }

  async insertBatch(shares: Share[]): Promise<void> {
    await this.model.createMany({
      data: shares.map((s) => this.mapper.toCreateInput(s)),
    });
  }

  /**
   * PPLNS Window Query - Uses stored procedure for performance
   * This remains as raw SQL due to complexity
   */
  async getPplnsWindow(
    blockDaaScore: bigint,
    windowSize: number
  ): Promise<Map<string, MinerShareStats>> {
    // Вычисляем нижнюю границу окна
    const minDaaScore = blockDaaScore - BigInt(windowSize);

    const result = await this.prisma.$queryRaw<
      Array<{
        miner_id: string;
        share_count: string;
        total_difficulty: string | number;
      }>
    >`
      SELECT * FROM get_pplns_share_window(
        ${minDaaScore.toString()}::numeric,
        ${blockDaaScore.toString()}::numeric,
        ${windowSize}
      )
    `;

    const stats = new Map<string, MinerShareStats>();

    for (const row of result) {
      // Handle scientific notation safely
      const difficultyValue = Number(row.total_difficulty ?? 0);
      const difficultyInt = Number.isFinite(difficultyValue)
        ? Math.floor(difficultyValue)
        : 0;

      stats.set(row.miner_id, {
        shareCount: parseInt(row.share_count, 10),
        totalDifficulty: BigInt(difficultyInt),
      });
    }

    return stats;
  }

  async countInWindow(
    blockDaaScore: bigint,
    windowSize: number
  ): Promise<number> {
    const minDaaScore = blockDaaScore - BigInt(windowSize);

    const result = await this.model.count({
      where: {
        blockDaaScore: {
          gte: minDaaScore.toString(),
          lte: blockDaaScore.toString(),
        },
        isValid: true,
        difficulty: { gt: 0 },
      },
    });

    return result;
  }

  async getMinerShareCount(
    minerId: string,
    fromDaaScore: bigint,
    toDaaScore: bigint
  ): Promise<number> {
    return this.model.count({
      where: {
        minerId,
        blockDaaScore: {
          gte: fromDaaScore.toString(),
          lte: toDaaScore.toString(),
        },
        isValid: true,
      },
    });
  }

  async deleteOlderThan(daaScore: bigint): Promise<number> {
    const result = await this.model.deleteMany({
      where: {
        blockDaaScore: { lt: daaScore.toString() },
      },
    });
    return result.count;
  }
}
```

### 4.4 Prisma Reward Repository

**Файл:** `src/features/rewards/infrastructure/repositories/prisma-reward.repository.ts`

```typescript
import { PrismaBaseRepository } from '../../../../core/infrastructure';
import type { IRewardRepository } from '../../domain/repositories/reward.repository.interface';
import { MinerReward } from '../../domain/entities/miner-reward.entity';
import { RewardMapper } from '../mappers/reward.mapper';

export class PrismaRewardRepository
  extends PrismaBaseRepository<MinerReward>
  implements IRewardRepository
{
  private readonly mapper = new RewardMapper();

  protected get model() {
    return this.prisma.reward;
  }

  protected toDomain(record: any): MinerReward {
    return this.mapper.toDomain(record);
  }

  async insertBatch(rewards: MinerReward[]): Promise<void> {
    await this.model.createMany({
      data: rewards.map((r) => this.mapper.toCreateInput(r)),
    });
  }

  async findByBlock(blockId: number): Promise<MinerReward[]> {
    const records = await this.model.findMany({
      where: { blockId },
      orderBy: { amount: 'desc' },
    });
    return records.map((r) => this.toDomain(r));
  }

  async findByMiner(
    minerId: string,
    options?: { limit?: number; offset?: number }
  ): Promise<MinerReward[]> {
    const records = await this.model.findMany({
      where: { minerId },
      orderBy: { createdAt: 'desc' },
      take: options?.limit,
      skip: options?.offset,
    });
    return records.map((r) => this.toDomain(r));
  }

  async getTotalByMiner(minerId: string): Promise<bigint> {
    const result = await this.prisma.$queryRaw<[{ total: string }]>`
      SELECT COALESCE(SUM(amount), 0)::text as total
      FROM rewards
      WHERE miner_id = ${minerId}
    `;
    return BigInt(result[0].total);
  }
}
```

### 4.5 Mappers

**Файл:** `src/features/rewards/infrastructure/mappers/share.mapper.ts`

```typescript
import type { Share as PrismaShare } from '@prisma/client';
import { Share } from '../../domain/entities/share.entity';
import type { IMapper } from '../../../../core/infrastructure';
import { decimalToBigInt, bigIntToDecimal } from '../../../../core/infrastructure';

export class ShareMapper implements IMapper<Share, PrismaShare> {
  toDomain(record: PrismaShare): Share {
    return new Share({
      id: record.id,  // BigInt from Prisma
      minerId: record.minerId,
      workerName: record.workerName,
      jobId: record.jobId,
      nonce: record.nonce,
      difficulty: decimalToBigInt(record.difficulty),
      shareDiff: decimalToBigInt(record.shareDiff),
      isValid: record.isValid,
      isBlock: record.isBlock,
      blockDaaScore: decimalToBigInt(record.blockDaaScore),
      createdAt: record.createdAt,
    });
  }

  toPersistence(entity: Share): Partial<PrismaShare> {
    return {
      isValid: entity.isValid,
      isBlock: entity.isBlock,
    };
  }

  toCreateInput(entity: Share) {
    return {
      minerId: entity.minerId,
      workerName: entity.workerName,
      jobId: entity.jobId,
      nonce: entity.nonce,
      difficulty: bigIntToDecimal(entity.difficulty),
      shareDiff: bigIntToDecimal(entity.shareDiff),
      isValid: entity.isValid,
      isBlock: entity.isBlock,
      blockDaaScore: bigIntToDecimal(entity.blockDaaScore),
    };
  }
}
```

**Файл:** `src/features/rewards/infrastructure/mappers/reward.mapper.ts`

```typescript
import type { Reward as PrismaReward } from '@prisma/client';
import { MinerReward } from '../../domain/entities/miner-reward.entity';
import type { IMapper } from '../../../../core/infrastructure';
import {
  decimalToBigInt,
  bigIntToDecimal,
  decimalToNumber,
} from '../../../../core/infrastructure';

export class RewardMapper implements IMapper<MinerReward, PrismaReward> {
  toDomain(record: PrismaReward): MinerReward {
    return new MinerReward({
      id: record.id,
      blockId: record.blockId,
      minerId: record.minerId,
      amount: decimalToBigInt(record.amount),
      sharePercent: decimalToNumber(record.sharePercent),
      createdAt: record.createdAt,
    });
  }

  toPersistence(entity: MinerReward): Partial<PrismaReward> {
    return {
      amount: bigIntToDecimal(entity.amount) as any,
      sharePercent: entity.sharePercent as any,
    };
  }

  toCreateInput(entity: MinerReward) {
    return {
      blockId: entity.blockId,
      minerId: entity.minerId,
      amount: bigIntToDecimal(entity.amount),
      sharePercent: entity.sharePercent,
    };
  }
}
```

### 4.6 Сохранить Stored Procedure

Stored procedure `get_pplns_share_window()` остаётся без изменений в миграциях Prisma.

### 4.7 Feature Index (Factory)

**Файл:** `src/features/rewards/index.ts`

```typescript
import { PrismaShareRepository } from './infrastructure/repositories/prisma-share.repository';
import { PrismaRewardRepository } from './infrastructure/repositories/prisma-reward.repository';
import { RewardService } from './application/reward.service';
import { RewardStrategyFactory } from './strategies/reward-strategy.factory';
import type { IShareRepository } from './domain/repositories/share.repository.interface';
import type { IRewardRepository } from './domain/repositories/reward.repository.interface';
import type { IEventEmitter } from '../../core/events';
import type { IMinerRepository } from '../miners/domain/repositories/miner.repository.interface';

export interface RewardsConfig {
  strategy: 'PPLNS' | 'SOLO';
  poolFeePercent: number;
  pplnsWindowSize: number;
  minSharesForPplns: number;
}

export interface RewardsFeature {
  shareRepository: IShareRepository;
  rewardRepository: IRewardRepository;
  rewardService: RewardService;
}

export function createRewardsFeature(
  minerRepository: IMinerRepository,
  eventEmitter: IEventEmitter,
  config: RewardsConfig
): RewardsFeature {
  const shareRepository = new PrismaShareRepository();
  const rewardRepository = new PrismaRewardRepository();

  const strategyFactory = new RewardStrategyFactory(
    shareRepository,
    config
  );

  const rewardService = new RewardService(
    shareRepository,
    rewardRepository,
    minerRepository,
    eventEmitter,
    strategyFactory,
    config
  );

  return {
    shareRepository,
    rewardRepository,
    rewardService,
  };
}

// Re-export domain types
export * from './domain/entities/share.entity';
export * from './domain/entities/miner-reward.entity';
export * from './domain/entities/reward-distribution.entity';
export * from './domain/repositories/share.repository.interface';
export * from './domain/repositories/reward.repository.interface';
```

## Файлы для создания

```
src/features/rewards/
├── domain/
│   ├── entities/
│   │   ├── reward-distribution.entity.ts
│   │   ├── miner-reward.entity.ts
│   │   └── share.entity.ts
│   └── repositories/
│       ├── share.repository.interface.ts
│       └── reward.repository.interface.ts
├── infrastructure/
│   ├── repositories/
│   │   ├── prisma-share.repository.ts
│   │   └── prisma-reward.repository.ts
│   └── mappers/
│       ├── share.mapper.ts
│       └── reward.mapper.ts
└── index.ts
```

## Удалить после миграции

- `src/features/rewards/infrastructure/postgres-share.repository.ts`
- `src/features/rewards/infrastructure/postgres-reward.repository.ts`

## Критерии завершения

- [ ] RewardDistribution aggregate с бизнес-логикой
- [ ] Share entity
- [ ] MinerReward entity
- [ ] PrismaShareRepository с PPLNS raw SQL
- [ ] PrismaRewardRepository
- [ ] Scientific notation fix сохранён
- [ ] PPLNS стратегия работает
- [ ] SOLO fallback работает
- [ ] E2E тесты проходят
- [ ] Stored procedure сохранена
