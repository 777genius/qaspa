# Iteration 1: Core Infrastructure

## Цель
Настроить Prisma и создать базовую инфраструктуру для всех репозиториев.

## Существующая инфраструктура (НЕ МЕНЯТЬ)

Следующие файлы уже существуют и должны быть переиспользованы:

```
src/core/domain/
├── aggregate-root.ts      # AggregateRoot<TId> - базовый класс агрегатов
├── domain-event.ts        # DomainEvent, BaseDomainEvent
├── repository.interface.ts
└── index.ts

src/core/events/
├── event-emitter.ts       # IEventEmitter, DomainEventEmitter
└── index.ts

src/database/
└── index.ts               # Текущий pg Pool (будет заменён)
```

**ВАЖНО:** `AggregateRoot<TId>` и `DomainEvent` уже реализованы и используются в Block entity.

## Задачи

### 1.1 Установка Prisma

```bash
npm install prisma @prisma/client
npx prisma init --datasource-provider postgresql
```

### 1.2 Создание Prisma Schema

**Файл:** `prisma/schema.prisma`

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

// === MINERS ===
model Miner {
  id              Int       @id @default(autoincrement())
  minerId         String    @unique @map("miner_id")
  stealthPubKey   String?   @map("stealth_pub_key")
  stealthViewKey  String?   @map("stealth_view_key")
  balance         Decimal   @default(0) @db.Decimal(30, 0)
  totalPaid       Decimal   @default(0) @map("total_paid") @db.Decimal(30, 0)
  createdAt       DateTime  @default(now()) @map("created_at")
  updatedAt       DateTime  @updatedAt @map("updated_at")

  blocks          Block[]
  shares          Share[]
  rewards         Reward[]
  payouts         Payout[]
  workers         Worker[]

  @@map("miners")
}

model Worker {
  id              Int       @id @default(autoincrement())
  minerId         String    @map("miner_id")
  workerName      String    @map("worker_name")
  lastSeen        DateTime? @map("last_seen")
  hashrate        Decimal   @default(0) @db.Decimal(30, 0)
  sharesAccepted  Int       @default(0) @map("shares_accepted")
  sharesRejected  Int       @default(0) @map("shares_rejected")
  createdAt       DateTime  @default(now()) @map("created_at")

  miner           Miner     @relation(fields: [minerId], references: [minerId])

  @@unique([minerId, workerName])
  @@map("workers")
}

// === BLOCKS ===
model Block {
  id                Int       @id @default(autoincrement())
  blockHash         String    @unique @map("block_hash")
  daaScore          Decimal   @map("daa_score") @db.Decimal(30, 0)
  blueScore         Decimal?  @map("blue_score") @db.Decimal(30, 0)
  minerId           String    @map("miner_id")
  workerName        String?   @map("worker_name")
  rewardAmount      Decimal   @map("reward_amount") @db.Decimal(30, 0)
  feeAmount         Decimal   @default(0) @map("fee_amount") @db.Decimal(30, 0)
  status            String    @default("PENDING")
  confirmationCount Int       @default(0) @map("confirmation_count")
  maturityDaaScore  Decimal?  @map("maturity_daa_score") @db.Decimal(30, 0)
  foundAt           DateTime  @default(now()) @map("found_at")
  confirmedAt       DateTime? @map("confirmed_at")
  errorMessage      String?   @map("error_message")

  miner             Miner     @relation(fields: [minerId], references: [minerId])
  rewards           Reward[]

  @@index([status])
  @@index([minerId])
  @@index([foundAt])
  @@map("blocks")
}

// === SHARES ===
model Share {
  id              BigInt    @id @default(autoincrement())  // BIGSERIAL для высокой нагрузки
  minerId         String    @map("miner_id")
  workerName      String    @map("worker_name")
  jobId           String    @map("job_id")
  nonce           String
  difficulty      Decimal   @db.Decimal(30, 0)
  shareDiff       Decimal   @map("share_diff") @db.Decimal(30, 0)
  isValid         Boolean   @default(true) @map("is_valid")
  isBlock         Boolean   @default(false) @map("is_block")
  blockDaaScore   Decimal   @map("block_daa_score") @db.Decimal(30, 0)
  createdAt       DateTime  @default(now()) @map("created_at")

  miner           Miner     @relation(fields: [minerId], references: [minerId])

  @@index([minerId])
  @@index([blockDaaScore])
  @@index([createdAt])
  @@index([isValid, difficulty])  // Для PPLNS запросов
  @@map("shares")
}

// === REWARDS ===
model Reward {
  id              Int       @id @default(autoincrement())
  blockId         Int       @map("block_id")
  minerId         String    @map("miner_id")
  amount          Decimal   @db.Decimal(30, 0)
  sharePercent    Decimal   @map("share_percent") @db.Decimal(10, 6)
  createdAt       DateTime  @default(now()) @map("created_at")

  block           Block     @relation(fields: [blockId], references: [id])
  miner           Miner     @relation(fields: [minerId], references: [minerId])

  @@index([blockId])
  @@index([minerId])
  @@map("rewards")
}

// === PAYOUTS ===
model Payout {
  id              Int       @id @default(autoincrement())
  minerId         String    @map("miner_id")
  amount          Decimal   @db.Decimal(30, 0)
  txId            String?   @map("tx_id")
  status          String    @default("PENDING")
  payoutType      String    @default("REGULAR") @map("payout_type")
  stealthAddress  String?   @map("stealth_address")
  createdAt       DateTime  @default(now()) @map("created_at")
  completedAt     DateTime? @map("completed_at")
  errorMessage    String?   @map("error_message")

  miner           Miner     @relation(fields: [minerId], references: [minerId])

  @@index([minerId])
  @@index([status])
  @@map("payouts")
}

// === POOL STATS ===
model PoolStats {
  id              Int       @id @default(autoincrement())
  hashrate        Decimal   @db.Decimal(30, 0)
  activeMiners    Int       @map("active_miners")
  activeWorkers   Int       @map("active_workers")
  blocksFound     Int       @map("blocks_found")
  totalPaid       Decimal   @map("total_paid") @db.Decimal(30, 0)
  createdAt       DateTime  @default(now()) @map("created_at")

  @@index([createdAt])
  @@map("pool_stats")
}
```

### 1.3 Prisma Client Singleton

**Файл:** `src/core/infrastructure/prisma/prisma.client.ts`

```typescript
import { PrismaClient } from '@prisma/client';

declare global {
  var prisma: PrismaClient | undefined;
}

const prismaClientSingleton = () => {
  return new PrismaClient({
    log: process.env.NODE_ENV === 'development'
      ? ['query', 'error', 'warn']
      : ['error'],
  });
};

export const prisma = globalThis.prisma ?? prismaClientSingleton();

if (process.env.NODE_ENV !== 'production') {
  globalThis.prisma = prisma;
}

/**
 * Graceful shutdown для Prisma Client
 * Вызывать при завершении приложения
 */
export async function disconnectPrisma(): Promise<void> {
  await prisma.$disconnect();
}

// Автоматический disconnect при завершении процесса
process.on('beforeExit', async () => {
  await disconnectPrisma();
});

export type { PrismaClient };
```

### 1.4 Base Repository

**Файл:** `src/core/infrastructure/prisma/base.repository.ts`

```typescript
import { PrismaClient } from '@prisma/client';
import { prisma } from './prisma.client';

export abstract class PrismaBaseRepository<TEntity, TWhereInput = unknown> {
  protected readonly prisma: PrismaClient = prisma;

  protected abstract get model(): any;
  protected abstract toDomain(record: any): TEntity;

  async findById(id: number): Promise<TEntity | null> {
    const record = await this.model.findUnique({ where: { id } });
    return record ? this.toDomain(record) : null;
  }

  async findMany(where?: TWhereInput, options?: {
    take?: number;
    skip?: number;
    orderBy?: any;
  }): Promise<TEntity[]> {
    const records = await this.model.findMany({
      where,
      ...options,
    });
    return records.map((r: any) => this.toDomain(r));
  }

  async count(where?: TWhereInput): Promise<number> {
    return this.model.count({ where });
  }

  async exists(where: TWhereInput): Promise<boolean> {
    const count = await this.model.count({ where });
    return count > 0;
  }
}
```

### 1.5 Transaction Helper

**Файл:** `src/core/infrastructure/prisma/transaction.ts`

```typescript
import { PrismaClient, Prisma } from '@prisma/client';
import { prisma } from './prisma.client';

export type TransactionClient = Omit<
  PrismaClient,
  '$connect' | '$disconnect' | '$on' | '$transaction' | '$use' | '$extends'
>;

export async function withTransaction<T>(
  fn: (tx: TransactionClient) => Promise<T>,
  options?: {
    maxWait?: number;
    timeout?: number;
    isolationLevel?: Prisma.TransactionIsolationLevel;
  }
): Promise<T> {
  return prisma.$transaction(fn, options);
}
```

### 1.6 Mapper Interface

**Файл:** `src/core/infrastructure/mappers/mapper.interface.ts`

```typescript
export interface IMapper<TDomain, TPersistence> {
  toDomain(persistence: TPersistence): TDomain;
  toPersistence(domain: TDomain): Partial<TPersistence>;
}

export interface ICreateMapper<TDomain, TPersistence, TCreateInput>
  extends IMapper<TDomain, TPersistence> {
  toCreateInput(domain: TDomain): TCreateInput;
}
```

### 1.7 BigInt/Decimal Utilities

**Файл:** `src/core/infrastructure/prisma/decimal-utils.ts`

```typescript
import { Decimal } from '@prisma/client/runtime/library';

/**
 * Convert Prisma Decimal to BigInt
 * Prisma returns Decimal for numeric/decimal columns
 */
export function decimalToBigInt(value: Decimal | null | undefined): bigint {
  if (value === null || value === undefined) return 0n;
  // Decimal.toString() returns the full number without scientific notation
  return BigInt(value.toFixed(0));
}

/**
 * Convert BigInt to string for Prisma input
 * Prisma accepts string for Decimal fields
 */
export function bigIntToDecimal(value: bigint): string {
  return value.toString();
}

/**
 * Safely convert Decimal to number (with precision loss warning)
 */
export function decimalToNumber(value: Decimal | null | undefined): number {
  if (value === null || value === undefined) return 0;
  return value.toNumber();
}
```

### 1.8 Сохранение Stored Procedures

Stored procedures должны быть сохранены в миграциях:

**Файл:** `prisma/migrations/[timestamp]_add_pplns_function/migration.sql`

```sql
-- PPLNS Share Window Function
-- Возвращает доли майнеров в окне от min_daa_score до max_daa_score
CREATE OR REPLACE FUNCTION get_pplns_share_window(
  p_min_daa_score NUMERIC,
  p_max_daa_score NUMERIC,
  p_window_size INTEGER
)
RETURNS TABLE (
  miner_id TEXT,
  share_count BIGINT,
  total_difficulty DOUBLE PRECISION
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    s.miner_id,
    COUNT(*)::BIGINT as share_count,
    SUM(s.difficulty)::DOUBLE PRECISION as total_difficulty
  FROM shares s
  WHERE s.is_valid = true
    AND s.difficulty > 0
    AND s.block_daa_score >= p_min_daa_score
    AND s.block_daa_score <= p_max_daa_score
  GROUP BY s.miner_id
  ORDER BY total_difficulty DESC
  LIMIT p_window_size
$$;

-- Increment Miner Balance (atomic operation)
CREATE OR REPLACE FUNCTION increment_miner_balance(
  p_miner_id TEXT,
  p_amount NUMERIC
)
RETURNS VOID
LANGUAGE sql
AS $$
  UPDATE miners
  SET balance = balance + p_amount,
      updated_at = NOW()
  WHERE miner_id = p_miner_id;
$$;
```

### 1.9 Миграция базы данных

```bash
# 1. Интроспекция существующей БД (если есть данные)
npx prisma db pull

# 2. Сравнить сгенерированную схему с нашей и объединить

# 3. Создать базовую миграцию
npx prisma migrate dev --name init

# 4. Добавить stored procedures вручную в миграцию

# 5. Генерация клиента
npx prisma generate
```

### 1.10 Обновление package.json

```json
{
  "scripts": {
    "db:generate": "prisma generate",
    "db:push": "prisma db push",
    "db:migrate": "prisma migrate dev",
    "db:migrate:deploy": "prisma migrate deploy",
    "db:studio": "prisma studio",
    "db:seed": "tsx prisma/seed.ts"
  }
}
```

## Файлы для создания

```
src/core/infrastructure/
├── prisma/
│   ├── prisma.client.ts
│   ├── base.repository.ts
│   ├── transaction.ts
│   ├── decimal-utils.ts       # BigInt/Decimal utilities
│   └── index.ts               # Экспорты для удобного импорта
└── mappers/
    ├── mapper.interface.ts
    └── index.ts

prisma/
├── schema.prisma
└── migrations/
    └── [timestamp]_init/
        └── migration.sql      # Includes stored procedures
```

### 1.11 Index файл для Prisma Infrastructure

**Файл:** `src/core/infrastructure/prisma/index.ts`

```typescript
/**
 * Prisma Infrastructure Module
 *
 * Централизованный экспорт всех Prisma-related utilities.
 */

// Client
export { prisma, disconnectPrisma, type PrismaClient } from './prisma.client';

// Base Repository
export { PrismaBaseRepository } from './base.repository';

// Transaction
export { withTransaction, type TransactionClient } from './transaction';

// Decimal Utilities
export {
  decimalToBigInt,
  bigIntToDecimal,
  decimalToNumber,
} from './decimal-utils';
```

**Файл:** `src/core/infrastructure/mappers/index.ts`

```typescript
export type { IMapper, ICreateMapper } from './mapper.interface';
```

**Файл:** `src/core/infrastructure/index.ts`

```typescript
/**
 * Infrastructure Module
 *
 * Все инфраструктурные утилиты для работы с Prisma.
 */

export * from './prisma';
export * from './mappers';
```

## Критерии завершения

- [ ] `npm install prisma @prisma/client` выполнено
- [ ] Prisma schema соответствует текущей БД
- [ ] Prisma Client генерируется без ошибок (`npx prisma generate`)
- [ ] Base Repository с generic типами реализован
- [ ] Transaction helper совместим с существующим `withTransaction`
- [ ] Decimal utilities для BigInt конвертации
- [ ] Mapper interface определён
- [ ] Stored procedures (`get_pplns_share_window`, `increment_miner_balance`) в миграции
- [ ] `npx prisma migrate dev` выполняется успешно
- [ ] Существующие тесты не ломаются (параллельная работа с pg)
