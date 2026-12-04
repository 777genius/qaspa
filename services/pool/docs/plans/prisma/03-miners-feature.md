# Iteration 3: Miners Feature

## Цель
Создать полноценный miners feature с DDD архитектурой.

## Текущее состояние

Miners логика разбросана по разным файлам. Нет чёткой domain модели.

**ВАЖНО:** Используется существующий `AggregateRoot<TId>` из `src/core/domain/aggregate-root.ts`.

## Задачи

### 3.1 Domain Entities

**Файл:** `src/features/miners/domain/entities/miner.entity.ts`

```typescript
import { AggregateRoot } from '../../../../core';
import { StealthAddressVO } from '../value-objects/stealth-address.vo';

export interface MinerProps {
  id: number;
  minerId: string;
  stealthAddress?: StealthAddressVO | null;
  balance: bigint;
  totalPaid: bigint;
  createdAt: Date;
  updatedAt: Date;
}

export class Miner extends AggregateRoot<number> {
  private readonly minerId: string;
  private stealthAddress: StealthAddressVO | null;
  private balance: bigint;
  private totalPaid: bigint;
  private readonly createdAt: Date;
  private updatedAt: Date;

  constructor(props: MinerProps) {
    super(props.id);
    this.minerId = props.minerId;
    this.stealthAddress = props.stealthAddress ?? null;
    this.balance = props.balance;
    this.totalPaid = props.totalPaid;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;
  }

  // Getters
  getMinerId(): string {
    return this.minerId;
  }

  getStealthAddress(): StealthAddressVO | null {
    return this.stealthAddress;
  }

  getBalance(): bigint {
    return this.balance;
  }

  getTotalPaid(): bigint {
    return this.totalPaid;
  }

  hasStealthAddress(): boolean {
    return this.stealthAddress !== null;
  }

  // Commands
  setStealthAddress(stealthAddress: StealthAddressVO): void {
    this.stealthAddress = stealthAddress;
    this.updatedAt = new Date();
  }

  addBalance(amount: bigint): void {
    if (amount < 0n) {
      throw new Error('Cannot add negative amount to balance');
    }
    this.balance += amount;
    this.updatedAt = new Date();
  }

  subtractBalance(amount: bigint): void {
    if (amount < 0n) {
      throw new Error('Cannot subtract negative amount from balance');
    }
    if (this.balance < amount) {
      throw new Error('Insufficient balance');
    }
    this.balance -= amount;
    this.updatedAt = new Date();
  }

  recordPayout(amount: bigint): void {
    this.subtractBalance(amount);
    this.totalPaid += amount;
  }

  canPayout(minPayoutAmount: bigint): boolean {
    return this.balance >= minPayoutAmount;
  }
}
```

**Файл:** `src/features/miners/domain/entities/worker.entity.ts`

```typescript
export interface WorkerProps {
  id?: number;
  minerId: string;
  workerName: string;
  lastSeen: Date | null;
  hashrate: bigint;
  sharesAccepted: number;
  sharesRejected: number;
  createdAt: Date;
}

export class Worker {
  readonly id?: number;
  readonly minerId: string;
  readonly workerName: string;
  private lastSeen: Date | null;
  private hashrate: bigint;
  private sharesAccepted: number;
  private sharesRejected: number;
  readonly createdAt: Date;

  constructor(props: WorkerProps) {
    this.id = props.id;
    this.minerId = props.minerId;
    this.workerName = props.workerName;
    this.lastSeen = props.lastSeen;
    this.hashrate = props.hashrate;
    this.sharesAccepted = props.sharesAccepted;
    this.sharesRejected = props.sharesRejected;
    this.createdAt = props.createdAt;
  }

  updateActivity(hashrate: bigint): void {
    this.lastSeen = new Date();
    this.hashrate = hashrate;
  }

  recordShare(isValid: boolean): void {
    if (isValid) {
      this.sharesAccepted++;
    } else {
      this.sharesRejected++;
    }
    this.lastSeen = new Date();
  }

  getEfficiency(): number {
    const total = this.sharesAccepted + this.sharesRejected;
    if (total === 0) return 0;
    return this.sharesAccepted / total;
  }

  isOnline(thresholdMs: number = 300000): boolean {
    if (!this.lastSeen) return false;
    return Date.now() - this.lastSeen.getTime() < thresholdMs;
  }

  // Getters
  getHashrate(): bigint {
    return this.hashrate;
  }

  getLastSeen(): Date | null {
    return this.lastSeen;
  }

  getSharesAccepted(): number {
    return this.sharesAccepted;
  }

  getSharesRejected(): number {
    return this.sharesRejected;
  }
}
```

### 3.2 Value Objects

**Файл:** `src/features/miners/domain/value-objects/stealth-address.vo.ts`

```typescript
export class StealthAddressVO {
  private constructor(
    private readonly pubKey: string,
    private readonly viewKey: string
  ) {}

  static create(pubKey: string, viewKey: string): StealthAddressVO {
    if (!pubKey || pubKey.length < 64) {
      throw new Error('Invalid stealth public key');
    }
    if (!viewKey || viewKey.length < 64) {
      throw new Error('Invalid stealth view key');
    }
    return new StealthAddressVO(pubKey, viewKey);
  }

  static fromNullable(
    pubKey: string | null,
    viewKey: string | null
  ): StealthAddressVO | null {
    if (!pubKey || !viewKey) return null;
    return StealthAddressVO.create(pubKey, viewKey);
  }

  getPubKey(): string {
    return this.pubKey;
  }

  getViewKey(): string {
    return this.viewKey;
  }

  equals(other: StealthAddressVO): boolean {
    return this.pubKey === other.pubKey && this.viewKey === other.viewKey;
  }
}
```

### 3.3 Repository Interface

**Файл:** `src/features/miners/domain/repositories/miner.repository.interface.ts`

```typescript
import type { Miner } from '../entities/miner.entity';

export interface IMinerRepository {
  findById(id: number): Promise<Miner | null>;
  findByMinerId(minerId: string): Promise<Miner | null>;
  findAll(options?: { limit?: number; offset?: number }): Promise<Miner[]>;
  findWithPositiveBalance(minAmount: bigint): Promise<Miner[]>;
  save(miner: Miner): Promise<void>;
  create(miner: Miner): Promise<Miner>;
  incrementBalance(minerId: string, amount: bigint): Promise<void>;
  count(): Promise<number>;
  countActive(thresholdMs: number): Promise<number>;
}
```

**Файл:** `src/features/miners/domain/repositories/worker.repository.interface.ts`

```typescript
import type { Worker } from '../entities/worker.entity';

export interface IWorkerRepository {
  findByMiner(minerId: string): Promise<Worker[]>;
  findByMinerAndName(minerId: string, workerName: string): Promise<Worker | null>;
  upsert(worker: Worker): Promise<Worker>;
  updateHashrates(updates: Array<{ minerId: string; workerName: string; hashrate: bigint }>): Promise<void>;
  countActiveByMiner(minerId: string, thresholdMs: number): Promise<number>;
}
```

### 3.4 Prisma Miner Repository

**Файл:** `src/features/miners/infrastructure/repositories/prisma-miner.repository.ts`

```typescript
import { PrismaBaseRepository } from '../../../../core/infrastructure';
import type { IMinerRepository } from '../../domain/repositories/miner.repository.interface';
import { Miner } from '../../domain/entities/miner.entity';
import { MinerMapper } from '../mappers/miner.mapper';

export class PrismaMinerRepository
  extends PrismaBaseRepository<Miner>
  implements IMinerRepository
{
  private readonly mapper = new MinerMapper();

  protected get model() {
    return this.prisma.miner;
  }

  protected toDomain(record: any): Miner {
    return this.mapper.toDomain(record);
  }

  async findByMinerId(minerId: string): Promise<Miner | null> {
    const record = await this.model.findUnique({
      where: { minerId },
    });
    return record ? this.toDomain(record) : null;
  }

  async findWithPositiveBalance(minAmount: bigint): Promise<Miner[]> {
    const records = await this.model.findMany({
      where: {
        balance: { gte: minAmount.toString() },
      },
    });
    return records.map((r) => this.toDomain(r));
  }

  async save(miner: Miner): Promise<void> {
    await this.model.update({
      where: { id: miner.id },
      data: this.mapper.toPersistence(miner),
    });
  }

  async create(miner: Miner): Promise<Miner> {
    const record = await this.model.create({
      data: this.mapper.toCreateInput(miner),
    });
    return this.toDomain(record);
  }

  async incrementBalance(minerId: string, amount: bigint): Promise<void> {
    // Используем raw SQL для атомарной операции
    await this.prisma.$executeRaw`
      UPDATE miners
      SET balance = balance + ${amount.toString()}::numeric,
          updated_at = NOW()
      WHERE miner_id = ${minerId}
    `;
  }

  async findAll(options?: { limit?: number; offset?: number }): Promise<Miner[]> {
    const records = await this.model.findMany({
      orderBy: { createdAt: 'desc' },
      take: options?.limit,
      skip: options?.offset,
    });
    return records.map((r) => this.toDomain(r));
  }

  async countActive(thresholdMs: number): Promise<number> {
    const threshold = new Date(Date.now() - thresholdMs);
    const result = await this.prisma.$queryRaw<[{ count: bigint }]>`
      SELECT COUNT(DISTINCT m.miner_id) as count
      FROM miners m
      JOIN workers w ON w.miner_id = m.miner_id
      WHERE w.last_seen > ${threshold}
    `;
    return Number(result[0].count);
  }
}
```

### 3.5 Prisma Worker Repository

**Файл:** `src/features/miners/infrastructure/repositories/prisma-worker.repository.ts`

```typescript
import { PrismaBaseRepository } from '../../../../core/infrastructure';
import type { IWorkerRepository } from '../../domain/repositories/worker.repository.interface';
import { Worker } from '../../domain/entities/worker.entity';
import { WorkerMapper } from '../mappers/worker.mapper';

export class PrismaWorkerRepository
  extends PrismaBaseRepository<Worker>
  implements IWorkerRepository
{
  private readonly mapper = new WorkerMapper();

  protected get model() {
    return this.prisma.worker;
  }

  protected toDomain(record: any): Worker {
    return this.mapper.toDomain(record);
  }

  async findByMiner(minerId: string): Promise<Worker[]> {
    const records = await this.model.findMany({
      where: { minerId },
      orderBy: { workerName: 'asc' },
    });
    return records.map((r) => this.toDomain(r));
  }

  async findByMinerAndName(
    minerId: string,
    workerName: string
  ): Promise<Worker | null> {
    const record = await this.model.findUnique({
      where: {
        minerId_workerName: { minerId, workerName },
      },
    });
    return record ? this.toDomain(record) : null;
  }

  async upsert(worker: Worker): Promise<Worker> {
    const data = this.mapper.toUpsertInput(worker);
    const record = await this.model.upsert({
      where: {
        minerId_workerName: {
          minerId: worker.minerId,
          workerName: worker.workerName,
        },
      },
      create: data,
      update: {
        lastSeen: data.lastSeen,
        hashrate: data.hashrate,
        sharesAccepted: data.sharesAccepted,
        sharesRejected: data.sharesRejected,
      },
    });
    return this.toDomain(record);
  }

  async updateHashrates(
    updates: Array<{ minerId: string; workerName: string; hashrate: bigint }>
  ): Promise<void> {
    // Batch update using transaction
    await this.prisma.$transaction(
      updates.map((u) =>
        this.model.update({
          where: {
            minerId_workerName: {
              minerId: u.minerId,
              workerName: u.workerName,
            },
          },
          data: {
            hashrate: u.hashrate.toString(),
            lastSeen: new Date(),
          },
        })
      )
    );
  }

  async countActiveByMiner(minerId: string, thresholdMs: number): Promise<number> {
    const threshold = new Date(Date.now() - thresholdMs);
    return this.model.count({
      where: {
        minerId,
        lastSeen: { gte: threshold },
      },
    });
  }
}
```

### 3.6 Miner Mapper

**Файл:** `src/features/miners/infrastructure/mappers/miner.mapper.ts`

```typescript
import type { Miner as PrismaMiner } from '@prisma/client';
import { Miner } from '../../domain/entities/miner.entity';
import { StealthAddressVO } from '../../domain/value-objects/stealth-address.vo';
import type { IMapper } from '../../../../core/infrastructure';
import { decimalToBigInt, bigIntToDecimal } from '../../../../core/infrastructure';

export class MinerMapper implements IMapper<Miner, PrismaMiner> {
  toDomain(record: PrismaMiner): Miner {
    return new Miner({
      id: record.id,
      minerId: record.minerId,
      stealthAddress: StealthAddressVO.fromNullable(
        record.stealthPubKey,
        record.stealthViewKey
      ),
      balance: decimalToBigInt(record.balance),
      totalPaid: decimalToBigInt(record.totalPaid),
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    });
  }

  toPersistence(entity: Miner): Partial<PrismaMiner> {
    const stealth = entity.getStealthAddress();
    return {
      stealthPubKey: stealth?.getPubKey() ?? null,
      stealthViewKey: stealth?.getViewKey() ?? null,
      balance: bigIntToDecimal(entity.getBalance()) as any,
      totalPaid: bigIntToDecimal(entity.getTotalPaid()) as any,
    };
  }

  toCreateInput(entity: Miner) {
    const stealth = entity.getStealthAddress();
    return {
      minerId: entity.getMinerId(),
      stealthPubKey: stealth?.getPubKey() ?? null,
      stealthViewKey: stealth?.getViewKey() ?? null,
      balance: bigIntToDecimal(entity.getBalance()),
      totalPaid: bigIntToDecimal(entity.getTotalPaid()),
    };
  }
}
```

### 3.7 Worker Mapper

**Файл:** `src/features/miners/infrastructure/mappers/worker.mapper.ts`

```typescript
import type { Worker as PrismaWorker } from '@prisma/client';
import { Worker } from '../../domain/entities/worker.entity';
import type { IMapper } from '../../../../core/infrastructure';
import { decimalToBigInt, bigIntToDecimal } from '../../../../core/infrastructure';

export class WorkerMapper implements IMapper<Worker, PrismaWorker> {
  toDomain(record: PrismaWorker): Worker {
    return new Worker({
      id: record.id,
      minerId: record.minerId,
      workerName: record.workerName,
      lastSeen: record.lastSeen,
      hashrate: decimalToBigInt(record.hashrate),
      sharesAccepted: record.sharesAccepted,
      sharesRejected: record.sharesRejected,
      createdAt: record.createdAt,
    });
  }

  toPersistence(entity: Worker): Partial<PrismaWorker> {
    return {
      lastSeen: entity.getLastSeen(),
      hashrate: bigIntToDecimal(entity.getHashrate()) as any,
      sharesAccepted: entity.getSharesAccepted(),
      sharesRejected: entity.getSharesRejected(),
    };
  }

  toUpsertInput(entity: Worker) {
    return {
      minerId: entity.minerId,
      workerName: entity.workerName,
      lastSeen: entity.getLastSeen(),
      hashrate: bigIntToDecimal(entity.getHashrate()),
      sharesAccepted: entity.getSharesAccepted(),
      sharesRejected: entity.getSharesRejected(),
    };
  }
}
```

### 3.8 Feature Index (Factory)

**Файл:** `src/features/miners/index.ts`

```typescript
import { PrismaMinerRepository } from './infrastructure/repositories/prisma-miner.repository';
import { PrismaWorkerRepository } from './infrastructure/repositories/prisma-worker.repository';
import type { IMinerRepository } from './domain/repositories/miner.repository.interface';
import type { IWorkerRepository } from './domain/repositories/worker.repository.interface';

export interface MinersFeature {
  minerRepository: IMinerRepository;
  workerRepository: IWorkerRepository;
}

export function createMinersFeature(): MinersFeature {
  const minerRepository = new PrismaMinerRepository();
  const workerRepository = new PrismaWorkerRepository();

  return {
    minerRepository,
    workerRepository,
  };
}

// Re-export domain types
export * from './domain/entities/miner.entity';
export * from './domain/entities/worker.entity';
export * from './domain/value-objects/stealth-address.vo';
export * from './domain/repositories/miner.repository.interface';
export * from './domain/repositories/worker.repository.interface';
```

## Файлы для создания

```
src/features/miners/
├── domain/
│   ├── entities/
│   │   ├── miner.entity.ts
│   │   └── worker.entity.ts
│   ├── value-objects/
│   │   └── stealth-address.vo.ts
│   └── repositories/
│       ├── miner.repository.interface.ts
│       └── worker.repository.interface.ts
├── infrastructure/
│   ├── repositories/
│   │   ├── prisma-miner.repository.ts
│   │   └── prisma-worker.repository.ts
│   └── mappers/
│       ├── miner.mapper.ts
│       └── worker.mapper.ts
└── index.ts
```

## Критерии завершения

- [ ] Miner entity с бизнес-логикой
- [ ] Worker entity
- [ ] StealthAddressVO value object
- [ ] PrismaMinerRepository с incrementBalance
- [ ] PrismaWorkerRepository
- [ ] Mappers для обоих entities
- [ ] Unit тесты для domain entities
- [ ] Интеграция с rewards feature работает
