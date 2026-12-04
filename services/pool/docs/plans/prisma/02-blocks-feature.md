# Iteration 2: Blocks Feature

## Цель
Заменить raw SQL repository на Prisma, сохранив существующую DDD архитектуру.

## Текущее состояние (НЕ МЕНЯТЬ)

**Уже готовые файлы (domain layer):**
- `src/features/blocks/domain/entities/block.entity.ts` — чистый domain, extends AggregateRoot<number>
- `src/features/blocks/domain/value-objects/block-status.vo.ts` — value object
- `src/features/blocks/domain/events/` — BlockConfirmedEvent, BlockOrphanedEvent, BlockRejectedEvent
- `src/features/blocks/domain/services/block-confirmation.service.ts` — использует IBlockRepository
- `src/features/blocks/domain/repositories/block.repository.interface.ts` — интерфейс

**Заменить:**
- `src/features/blocks/infrastructure/block.repository.ts` — raw SQL → Prisma

## Задачи

### 2.1 Block Mapper

**Файл:** `src/features/blocks/infrastructure/mappers/block.mapper.ts`

```typescript
import type { Block as PrismaBlock } from '@prisma/client';
import { Block } from '../../domain/entities/block.entity';
import { BlockStatusVO } from '../../domain/value-objects/block-status.vo';
import type { IMapper } from '../../../../core/infrastructure';
import { decimalToBigInt, bigIntToDecimal } from '../../../../core/infrastructure';

export class BlockMapper implements IMapper<Block, PrismaBlock> {
  toDomain(record: PrismaBlock): Block {
    return new Block({
      id: record.id,
      blockHash: record.blockHash,
      daaScore: decimalToBigInt(record.daaScore),
      blueScore: record.blueScore ? decimalToBigInt(record.blueScore) : null,
      minerId: record.minerId,
      workerName: record.workerName,
      rewardAmount: decimalToBigInt(record.rewardAmount),
      feeAmount: decimalToBigInt(record.feeAmount),
      status: BlockStatusVO.fromString(record.status),
      confirmationCount: record.confirmationCount,
      maturityDaaScore: record.maturityDaaScore
        ? decimalToBigInt(record.maturityDaaScore)
        : null,
      foundAt: record.foundAt,
      confirmedAt: record.confirmedAt,
      errorMessage: record.errorMessage,
    });
  }

  toPersistence(entity: Block): Partial<PrismaBlock> {
    return {
      status: entity.getStatusString(),
      confirmationCount: entity.getConfirmationCount(),
      maturityDaaScore: entity.getMaturityDaaScore()
        ? bigIntToDecimal(entity.getMaturityDaaScore()!) as any
        : null,
      confirmedAt: entity.getConfirmedAt(),
      errorMessage: entity.getErrorMessage(),
    };
  }

  toCreateInput(entity: Block) {
    return {
      blockHash: entity.getBlockHash(),
      daaScore: bigIntToDecimal(entity.getDaaScore()),
      blueScore: entity.getBlueScore()
        ? bigIntToDecimal(entity.getBlueScore()!)
        : null,
      minerId: entity.getMinerId(),
      workerName: entity.getWorkerName(),
      rewardAmount: bigIntToDecimal(entity.getRewardAmount()),
      feeAmount: bigIntToDecimal(entity.getFeeAmount()),
      status: entity.getStatusString(),
      confirmationCount: entity.getConfirmationCount(),
    };
  }
}
```

### 2.2 Prisma Block Repository

**Файл:** `src/features/blocks/infrastructure/repositories/prisma-block.repository.ts`

```typescript
import { Prisma } from '@prisma/client';
import { PrismaBaseRepository } from '../../../../core/infrastructure';
import type { IBlockRepository } from '../../domain/repositories/block.repository.interface';
import { Block } from '../../domain/entities/block.entity';
import { BlockMapper } from '../mappers/block.mapper';

type BlockWhereInput = Prisma.BlockWhereInput;

export class PrismaBlockRepository
  extends PrismaBaseRepository<Block, BlockWhereInput>
  implements IBlockRepository
{
  private readonly mapper = new BlockMapper();

  protected get model() {
    return this.prisma.block;
  }

  protected toDomain(record: any): Block {
    return this.mapper.toDomain(record);
  }

  async findByHash(hash: string): Promise<Block | null> {
    const record = await this.model.findUnique({
      where: { blockHash: hash },
    });
    return record ? this.toDomain(record) : null;
  }

  async findPendingBlocks(): Promise<Block[]> {
    const records = await this.model.findMany({
      where: { status: 'PENDING' },
      orderBy: { foundAt: 'asc' },
    });
    return records.map((r) => this.toDomain(r));
  }

  async save(block: Block): Promise<boolean> {
    const data = this.mapper.toPersistence(block);
    const newStatus = block.getStatusString();
    const isPendingToFinal =
      newStatus === 'CONFIRMED' ||
      newStatus === 'ORPHANED' ||
      newStatus === 'REJECTED';

    if (isPendingToFinal) {
      // Optimistic locking: only update if still PENDING
      const result = await this.prisma.$executeRaw`
        UPDATE blocks SET
          status = ${newStatus},
          confirmation_count = ${block.getConfirmationCount()},
          maturity_daa_score = ${block.getMaturityDaaScore()?.toString() ?? null},
          confirmed_at = ${block.getConfirmedAt()},
          error_message = ${block.getErrorMessage()}
        WHERE id = ${block.id} AND status = 'PENDING'
      `;
      return result > 0;
    }

    await this.model.update({
      where: { id: block.id },
      data,
    });
    return true;
  }

  async countPending(): Promise<number> {
    return this.model.count({
      where: { status: 'PENDING' },
    });
  }

  async insert(block: Block): Promise<Block> {
    const data = this.mapper.toCreateInput(block);
    const record = await this.model.create({ data });
    return this.toDomain(record);
  }

  // Additional query methods
  async findByMiner(
    minerId: string,
    options?: { limit?: number; offset?: number }
  ): Promise<Block[]> {
    const records = await this.model.findMany({
      where: { minerId },
      orderBy: { foundAt: 'desc' },
      take: options?.limit,
      skip: options?.offset,
    });
    return records.map((r) => this.toDomain(r));
  }

  async getStats(): Promise<{
    total: number;
    pending: number;
    confirmed: number;
    orphaned: number;
  }> {
    const [total, pending, confirmed, orphaned] = await Promise.all([
      this.model.count(),
      this.model.count({ where: { status: 'PENDING' } }),
      this.model.count({ where: { status: 'CONFIRMED' } }),
      this.model.count({ where: { status: 'ORPHANED' } }),
    ]);
    return { total, pending, confirmed, orphaned };
  }
}
```

### 2.3 Расширенные интерфейсы (ISP)

**Файл:** `src/features/blocks/domain/repositories/block-reader.interface.ts`

```typescript
import type { Block } from '../entities/block.entity';

export interface IBlockReader {
  findById(id: number): Promise<Block | null>;
  findByHash(hash: string): Promise<Block | null>;
  findPendingBlocks(): Promise<Block[]>;
  countPending(): Promise<number>;
}
```

**Файл:** `src/features/blocks/domain/repositories/block-writer.interface.ts`

```typescript
import type { Block } from '../entities/block.entity';

export interface IBlockWriter {
  save(block: Block): Promise<boolean>;
  insert(block: Block): Promise<Block>;
}
```

**Обновить:** `src/features/blocks/domain/repositories/block.repository.interface.ts`

```typescript
import type { IBlockReader } from './block-reader.interface';
import type { IBlockWriter } from './block-writer.interface';

export interface IBlockRepository extends IBlockReader, IBlockWriter {}
```

### 2.4 Обновить DI/Factory

**Обновить:** `src/features/blocks/index.ts`

```typescript
import { PrismaBlockRepository } from './infrastructure/repositories/prisma-block.repository';
import {
  BlockConfirmationService,
  type INetworkAdapter,
  type BlockConfirmationConfig,
} from './domain/services/block-confirmation.service';
import { BlockConfirmationJob } from './application/block-confirmation.job';
import type { IEventEmitter } from '../../core/events';
import type { IBlockRepository } from './domain/repositories';

export interface BlocksFeature {
  repository: IBlockRepository;
  confirmationService: BlockConfirmationService;
  confirmationJob: BlockConfirmationJob;
}

export function createBlocksFeature(
  networkAdapter: INetworkAdapter,
  eventEmitter: IEventEmitter,
  config: BlockConfirmationConfig & { jobIntervalMs: number }
): BlocksFeature {
  const blockRepository = new PrismaBlockRepository();

  const confirmationService = new BlockConfirmationService(
    blockRepository,
    networkAdapter,
    eventEmitter,
    config
  );

  const confirmationJob = new BlockConfirmationJob(
    confirmationService,
    { intervalMs: config.jobIntervalMs }
  );

  return {
    repository: blockRepository,
    confirmationService,
    confirmationJob,
  };
}

// Re-export domain types
export * from './domain/entities/block.entity';
export * from './domain/value-objects/block-status.vo';
export * from './domain/repositories';
export * from './domain/events';
export * from './domain/services/block-confirmation.service';
```

## Файлы для создания/изменения

```
src/features/blocks/
├── domain/
│   └── repositories/
│       ├── block.repository.interface.ts  (UPDATE)
│       ├── block-reader.interface.ts      (CREATE)
│       └── block-writer.interface.ts      (CREATE)
├── infrastructure/
│   ├── repositories/
│   │   └── prisma-block.repository.ts     (CREATE)
│   └── mappers/
│       └── block.mapper.ts                (CREATE)
└── index.ts                               (CREATE)
```

## Удалить после миграции

- `src/features/blocks/infrastructure/block.repository.ts` (старый raw SQL)

## Критерии завершения

- [ ] BlockMapper конвертирует domain ↔ Prisma
- [ ] PrismaBlockRepository реализует IBlockRepository
- [ ] Optimistic locking работает для race conditions
- [ ] ISP интерфейсы разделены (Reader/Writer)
- [ ] Все существующие тесты проходят
- [ ] E2E тесты проходят с новым репозиторием
- [ ] Старый repository удалён
