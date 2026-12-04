# Iteration 5: Payouts Feature

## Цель
Создать payouts feature для управления выплатами майнерам.

## Текущее состояние

Логика выплат частично реализована, но требует структурирования.

**ВАЖНО:** Используется существующий `AggregateRoot<TId>` из `src/core/domain/aggregate-root.ts`.

## Задачи

### 5.1 Domain Entities

**Файл:** `src/features/payouts/domain/entities/payout.entity.ts`

```typescript
import { AggregateRoot } from '../../../../core';
import { PayoutStatusVO, PayoutStatus } from '../value-objects/payout-status.vo';
import { PayoutTypeVO, PayoutType } from '../value-objects/payout-type.vo';

export interface PayoutProps {
  id?: number;
  minerId: string;
  amount: bigint;
  txId: string | null;
  status: PayoutStatusVO;
  payoutType: PayoutTypeVO;
  stealthAddress: string | null;
  createdAt: Date;
  completedAt: Date | null;
  errorMessage: string | null;
}

export class Payout extends AggregateRoot<number> {
  private readonly minerId: string;
  private readonly amount: bigint;
  private txId: string | null;
  private status: PayoutStatusVO;
  private readonly payoutType: PayoutTypeVO;
  private readonly stealthAddress: string | null;
  private readonly createdAt: Date;
  private completedAt: Date | null;
  private errorMessage: string | null;

  constructor(props: PayoutProps) {
    super(props.id ?? 0);
    this.minerId = props.minerId;
    this.amount = props.amount;
    this.txId = props.txId;
    this.status = props.status;
    this.payoutType = props.payoutType;
    this.stealthAddress = props.stealthAddress;
    this.createdAt = props.createdAt;
    this.completedAt = props.completedAt;
    this.errorMessage = props.errorMessage;
  }

  static createRegular(minerId: string, amount: bigint): Payout {
    return new Payout({
      minerId,
      amount,
      txId: null,
      status: PayoutStatusVO.pending(),
      payoutType: PayoutTypeVO.regular(),
      stealthAddress: null,
      createdAt: new Date(),
      completedAt: null,
      errorMessage: null,
    });
  }

  static createStealth(
    minerId: string,
    amount: bigint,
    stealthAddress: string
  ): Payout {
    return new Payout({
      minerId,
      amount,
      txId: null,
      status: PayoutStatusVO.pending(),
      payoutType: PayoutTypeVO.stealth(),
      stealthAddress,
      createdAt: new Date(),
      completedAt: null,
      errorMessage: null,
    });
  }

  // Commands
  markProcessing(): void {
    if (!this.status.isPending()) {
      throw new Error('Can only process pending payouts');
    }
    this.status = PayoutStatusVO.processing();
  }

  complete(txId: string): void {
    if (!this.status.isProcessing()) {
      throw new Error('Can only complete processing payouts');
    }
    this.txId = txId;
    this.status = PayoutStatusVO.completed();
    this.completedAt = new Date();
  }

  fail(errorMessage: string): void {
    this.status = PayoutStatusVO.failed();
    this.errorMessage = errorMessage;
  }

  // Getters
  getMinerId(): string {
    return this.minerId;
  }

  getAmount(): bigint {
    return this.amount;
  }

  getTxId(): string | null {
    return this.txId;
  }

  getStatus(): PayoutStatus {
    return this.status.getValue();
  }

  getStatusString(): string {
    return this.status.toString();
  }

  getPayoutType(): PayoutType {
    return this.payoutType.getValue();
  }

  isStealth(): boolean {
    return this.payoutType.isStealth();
  }

  getStealthAddress(): string | null {
    return this.stealthAddress;
  }

  isPending(): boolean {
    return this.status.isPending();
  }

  isCompleted(): boolean {
    return this.status.isCompleted();
  }

  isFailed(): boolean {
    return this.status.isFailed();
  }

  getErrorMessage(): string | null {
    return this.errorMessage;
  }

  getCompletedAt(): Date | null {
    return this.completedAt;
  }

  getCreatedAt(): Date {
    return this.createdAt;
  }
}
```

### 5.2 Value Objects

**Файл:** `src/features/payouts/domain/value-objects/payout-status.vo.ts`

```typescript
export enum PayoutStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
}

export class PayoutStatusVO {
  private constructor(private readonly value: PayoutStatus) {}

  static pending(): PayoutStatusVO {
    return new PayoutStatusVO(PayoutStatus.PENDING);
  }

  static processing(): PayoutStatusVO {
    return new PayoutStatusVO(PayoutStatus.PROCESSING);
  }

  static completed(): PayoutStatusVO {
    return new PayoutStatusVO(PayoutStatus.COMPLETED);
  }

  static failed(): PayoutStatusVO {
    return new PayoutStatusVO(PayoutStatus.FAILED);
  }

  static fromString(value: string): PayoutStatusVO {
    const status = PayoutStatus[value as keyof typeof PayoutStatus];
    if (!status) {
      throw new Error(`Invalid payout status: ${value}`);
    }
    return new PayoutStatusVO(status);
  }

  getValue(): PayoutStatus {
    return this.value;
  }

  isPending(): boolean {
    return this.value === PayoutStatus.PENDING;
  }

  isProcessing(): boolean {
    return this.value === PayoutStatus.PROCESSING;
  }

  isCompleted(): boolean {
    return this.value === PayoutStatus.COMPLETED;
  }

  isFailed(): boolean {
    return this.value === PayoutStatus.FAILED;
  }

  toString(): string {
    return this.value;
  }
}
```

**Файл:** `src/features/payouts/domain/value-objects/payout-type.vo.ts`

```typescript
export enum PayoutType {
  REGULAR = 'REGULAR',
  STEALTH = 'STEALTH',
}

export class PayoutTypeVO {
  private constructor(private readonly value: PayoutType) {}

  static regular(): PayoutTypeVO {
    return new PayoutTypeVO(PayoutType.REGULAR);
  }

  static stealth(): PayoutTypeVO {
    return new PayoutTypeVO(PayoutType.STEALTH);
  }

  static fromString(value: string): PayoutTypeVO {
    const type = PayoutType[value as keyof typeof PayoutType];
    if (!type) {
      throw new Error(`Invalid payout type: ${value}`);
    }
    return new PayoutTypeVO(type);
  }

  getValue(): PayoutType {
    return this.value;
  }

  isRegular(): boolean {
    return this.value === PayoutType.REGULAR;
  }

  isStealth(): boolean {
    return this.value === PayoutType.STEALTH;
  }

  toString(): string {
    return this.value;
  }
}
```

### 5.3 Repository Interface

**Файл:** `src/features/payouts/domain/repositories/payout.repository.interface.ts`

```typescript
import type { Payout } from '../entities/payout.entity';

export interface IPayoutRepository {
  findById(id: number): Promise<Payout | null>;
  findByMiner(
    minerId: string,
    options?: { limit?: number; offset?: number }
  ): Promise<Payout[]>;
  findPending(): Promise<Payout[]>;
  findProcessing(): Promise<Payout[]>;
  create(payout: Payout): Promise<Payout>;
  save(payout: Payout): Promise<void>;
  getTotalPaidByMiner(minerId: string): Promise<bigint>;
  getStats(): Promise<{
    pending: number;
    processing: number;
    completed: number;
    failed: number;
    totalPaid: bigint;
  }>;
}
```

### 5.4 Prisma Payout Repository

**Файл:** `src/features/payouts/infrastructure/repositories/prisma-payout.repository.ts`

```typescript
import { PrismaBaseRepository } from '../../../../core/infrastructure';
import type { IPayoutRepository } from '../../domain/repositories/payout.repository.interface';
import { Payout } from '../../domain/entities/payout.entity';
import { PayoutMapper } from '../mappers/payout.mapper';

export class PrismaPayoutRepository
  extends PrismaBaseRepository<Payout>
  implements IPayoutRepository
{
  private readonly mapper = new PayoutMapper();

  protected get model() {
    return this.prisma.payout;
  }

  protected toDomain(record: any): Payout {
    return this.mapper.toDomain(record);
  }

  async findByMiner(
    minerId: string,
    options?: { limit?: number; offset?: number }
  ): Promise<Payout[]> {
    const records = await this.model.findMany({
      where: { minerId },
      orderBy: { createdAt: 'desc' },
      take: options?.limit,
      skip: options?.offset,
    });
    return records.map((r) => this.toDomain(r));
  }

  async findPending(): Promise<Payout[]> {
    const records = await this.model.findMany({
      where: { status: 'PENDING' },
      orderBy: { createdAt: 'asc' },
    });
    return records.map((r) => this.toDomain(r));
  }

  async findProcessing(): Promise<Payout[]> {
    const records = await this.model.findMany({
      where: { status: 'PROCESSING' },
      orderBy: { createdAt: 'asc' },
    });
    return records.map((r) => this.toDomain(r));
  }

  async create(payout: Payout): Promise<Payout> {
    const record = await this.model.create({
      data: this.mapper.toCreateInput(payout),
    });
    return this.toDomain(record);
  }

  async save(payout: Payout): Promise<void> {
    await this.model.update({
      where: { id: payout.id },
      data: this.mapper.toPersistence(payout),
    });
  }

  async getTotalPaidByMiner(minerId: string): Promise<bigint> {
    const result = await this.prisma.$queryRaw<[{ total: string }]>`
      SELECT COALESCE(SUM(amount), 0)::text as total
      FROM payouts
      WHERE miner_id = ${minerId}
        AND status = 'COMPLETED'
    `;
    return BigInt(result[0].total);
  }

  async getStats(): Promise<{
    pending: number;
    processing: number;
    completed: number;
    failed: number;
    totalPaid: bigint;
  }> {
    const [pending, processing, completed, failed, totalResult] =
      await Promise.all([
        this.model.count({ where: { status: 'PENDING' } }),
        this.model.count({ where: { status: 'PROCESSING' } }),
        this.model.count({ where: { status: 'COMPLETED' } }),
        this.model.count({ where: { status: 'FAILED' } }),
        this.prisma.$queryRaw<[{ total: string }]>`
          SELECT COALESCE(SUM(amount), 0)::text as total
          FROM payouts
          WHERE status = 'COMPLETED'
        `,
      ]);

    return {
      pending,
      processing,
      completed,
      failed,
      totalPaid: BigInt(totalResult[0].total),
    };
  }
}
```

### 5.5 Payout Mapper

**Файл:** `src/features/payouts/infrastructure/mappers/payout.mapper.ts`

```typescript
import type { Payout as PrismaPayout } from '@prisma/client';
import { Payout } from '../../domain/entities/payout.entity';
import { PayoutStatusVO } from '../../domain/value-objects/payout-status.vo';
import { PayoutTypeVO } from '../../domain/value-objects/payout-type.vo';
import type { IMapper } from '../../../../core/infrastructure';
import { decimalToBigInt, bigIntToDecimal } from '../../../../core/infrastructure';

export class PayoutMapper implements IMapper<Payout, PrismaPayout> {
  toDomain(record: PrismaPayout): Payout {
    return new Payout({
      id: record.id,
      minerId: record.minerId,
      amount: decimalToBigInt(record.amount),
      txId: record.txId,
      status: PayoutStatusVO.fromString(record.status),
      payoutType: PayoutTypeVO.fromString(record.payoutType),
      stealthAddress: record.stealthAddress,
      createdAt: record.createdAt,
      completedAt: record.completedAt,
      errorMessage: record.errorMessage,
    });
  }

  toPersistence(entity: Payout): Partial<PrismaPayout> {
    return {
      txId: entity.getTxId(),
      status: entity.getStatusString(),
      completedAt: entity.getCompletedAt(),
      errorMessage: entity.getErrorMessage(),
    };
  }

  toCreateInput(entity: Payout) {
    return {
      minerId: entity.getMinerId(),
      amount: bigIntToDecimal(entity.getAmount()),
      status: entity.getStatusString(),
      payoutType: entity.getPayoutType(),
      stealthAddress: entity.getStealthAddress(),
    };
  }
}
```

### 5.6 Payout Service

**Файл:** `src/features/payouts/application/services/payout.service.ts`

```typescript
import type { IPayoutRepository } from '../../domain/repositories/payout.repository.interface';
import type { IMinerRepository } from '../../../miners/domain/repositories/miner.repository.interface';
import { Payout } from '../../domain/entities/payout.entity';

export interface PayoutConfig {
  minPayoutAmount: bigint;
  maxPayoutsPerBatch: number;
}

export class PayoutService {
  constructor(
    private readonly payoutRepo: IPayoutRepository,
    private readonly minerRepo: IMinerRepository,
    private readonly config: PayoutConfig
  ) {}

  async createPayout(minerId: string): Promise<Payout | null> {
    const miner = await this.minerRepo.findByMinerId(minerId);
    if (!miner) {
      throw new Error(`Miner not found: ${minerId}`);
    }

    if (!miner.canPayout(this.config.minPayoutAmount)) {
      return null;
    }

    const amount = miner.getBalance();
    const payout = miner.hasStealthAddress()
      ? Payout.createStealth(
          minerId,
          amount,
          miner.getStealthAddress()!.getPubKey()
        )
      : Payout.createRegular(minerId, amount);

    return this.payoutRepo.create(payout);
  }

  async processPendingPayouts(): Promise<{
    processed: number;
    failed: number;
  }> {
    const pendingPayouts = await this.payoutRepo.findPending();
    let processed = 0;
    let failed = 0;

    for (const payout of pendingPayouts.slice(
      0,
      this.config.maxPayoutsPerBatch
    )) {
      try {
        payout.markProcessing();
        await this.payoutRepo.save(payout);

        // TODO: Integrate with wallet for actual transaction
        // const txId = await this.walletService.sendPayout(payout);

        // payout.complete(txId);
        // await this.payoutRepo.save(payout);

        processed++;
      } catch (error) {
        const errMsg =
          error instanceof Error ? error.message : String(error);
        payout.fail(errMsg);
        await this.payoutRepo.save(payout);
        failed++;
      }
    }

    return { processed, failed };
  }
}
```

## Файлы для создания

```
src/features/payouts/
├── domain/
│   ├── entities/
│   │   └── payout.entity.ts
│   ├── value-objects/
│   │   ├── payout-status.vo.ts
│   │   └── payout-type.vo.ts
│   └── repositories/
│       └── payout.repository.interface.ts
├── application/
│   └── services/
│       └── payout.service.ts
├── infrastructure/
│   ├── repositories/
│   │   └── prisma-payout.repository.ts
│   └── mappers/
│       └── payout.mapper.ts
└── index.ts
```

### 5.7 Feature Index (Factory)

**Файл:** `src/features/payouts/index.ts`

```typescript
import { PrismaPayoutRepository } from './infrastructure/repositories/prisma-payout.repository';
import { PayoutService, type PayoutConfig } from './application/services/payout.service';
import type { IPayoutRepository } from './domain/repositories/payout.repository.interface';
import type { IMinerRepository } from '../miners/domain/repositories/miner.repository.interface';

export interface PayoutsFeature {
  payoutRepository: IPayoutRepository;
  payoutService: PayoutService;
}

export function createPayoutsFeature(
  minerRepository: IMinerRepository,
  config: PayoutConfig
): PayoutsFeature {
  const payoutRepository = new PrismaPayoutRepository();

  const payoutService = new PayoutService(
    payoutRepository,
    minerRepository,
    config
  );

  return {
    payoutRepository,
    payoutService,
  };
}

// Re-export domain types
export * from './domain/entities/payout.entity';
export * from './domain/value-objects/payout-status.vo';
export * from './domain/value-objects/payout-type.vo';
export * from './domain/repositories/payout.repository.interface';
export { PayoutConfig } from './application/services/payout.service';
```

## Критерии завершения

- [ ] Payout entity с state machine
- [ ] PayoutStatusVO value object
- [ ] PayoutTypeVO value object
- [ ] PrismaPayoutRepository
- [ ] PayoutService с базовой логикой
- [ ] Support для stealth payouts
- [ ] Unit тесты для domain
- [ ] Интеграция с miners feature
