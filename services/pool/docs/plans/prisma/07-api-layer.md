# Iteration 7: API Layer (Thin Controllers)

## Цель
Рефакторинг API routes в тонкие контроллеры без бизнес-логики.

## Принципы

- **Thin Controllers** — только валидация и вызов services
- **No Business Logic** — вся логика в domain/application слоях
- **Dependency Injection** — services инжектятся в controllers
- **Error Handling** — централизованная обработка ошибок
- **Validation** — Zod schemas для input validation

## Текущее состояние

API routes содержат бизнес-логику и прямые SQL запросы.

## Задачи

### 7.1 API Container (DI)

**Файл:** `src/api/container.ts`

```typescript
import { PrismaBlockRepository } from '../features/blocks/infrastructure/repositories/prisma-block.repository';
import { PrismaMinerRepository } from '../features/miners/infrastructure/repositories/prisma-miner.repository';
import { PrismaShareRepository } from '../features/rewards/infrastructure/repositories/prisma-share.repository';
import { PrismaRewardRepository } from '../features/rewards/infrastructure/repositories/prisma-reward.repository';
import { PrismaPayoutRepository } from '../features/payouts/infrastructure/repositories/prisma-payout.repository';
import { PrismaStatsRepository } from '../features/stats/infrastructure/repositories/prisma-stats.repository';

import { RewardService } from '../features/rewards/application/reward.service';
import { PayoutService } from '../features/payouts/application/services/payout.service';

import { GetPoolStatsQuery } from '../features/stats/application/queries/get-pool-stats.query';
import { GetMinerStatsQuery } from '../features/stats/application/queries/get-miner-stats.query';
import { GetBlocksQuery } from '../features/stats/application/queries/get-blocks.query';

import { DomainEventEmitter } from '../core/events/event-emitter';
import type { INetworkAdapter } from '../features/blocks/domain/services/block-confirmation.service';
import type { IBlockRepository } from '../features/blocks/domain/repositories/block.repository.interface';
import type { IMinerRepository } from '../features/miners/domain/repositories/miner.repository.interface';
import type { IShareRepository } from '../features/rewards/domain/repositories/share.repository.interface';
import type { IRewardRepository } from '../features/rewards/domain/repositories/reward.repository.interface';
import type { IPayoutRepository } from '../features/payouts/domain/repositories/payout.repository.interface';
import type { IStatsRepository } from '../features/stats/domain/repositories/stats.repository.interface';
import { loadConfig } from '../config';

export interface ApiContainer {
  // Repositories (using interfaces for DI)
  blockRepository: IBlockRepository;
  minerRepository: IMinerRepository;
  shareRepository: IShareRepository;
  rewardRepository: IRewardRepository;
  payoutRepository: IPayoutRepository;
  statsRepository: IStatsRepository;

  // Services
  rewardService: RewardService;
  payoutService: PayoutService;

  // Queries
  getPoolStatsQuery: GetPoolStatsQuery;
  getMinerStatsQuery: GetMinerStatsQuery;
  getBlocksQuery: GetBlocksQuery;
}

export function createApiContainer(
  networkAdapter: INetworkAdapter
): ApiContainer {
  const config = loadConfig();

  // Repositories
  const blockRepository = new PrismaBlockRepository();
  const minerRepository = new PrismaMinerRepository();
  const shareRepository = new PrismaShareRepository();
  const rewardRepository = new PrismaRewardRepository();
  const payoutRepository = new PrismaPayoutRepository();
  const statsRepository = new PrismaStatsRepository();

  // Event emitter
  const eventEmitter = new DomainEventEmitter();

  // Services
  const rewardService = new RewardService(
    // ... dependencies
  );

  const payoutService = new PayoutService(
    payoutRepository,
    minerRepository,
    {
      minPayoutAmount: config.payouts.minPayoutAmount,
      maxPayoutsPerBatch: config.payouts.maxPayoutsPerBatch,
    }
  );

  // Queries
  const getPoolStatsQuery = new GetPoolStatsQuery(statsRepository);
  const getMinerStatsQuery = new GetMinerStatsQuery(statsRepository);
  const getBlocksQuery = new GetBlocksQuery(statsRepository);

  return {
    blockRepository,
    minerRepository,
    shareRepository,
    rewardRepository,
    payoutRepository,
    statsRepository,
    rewardService,
    payoutService,
    getPoolStatsQuery,
    getMinerStatsQuery,
    getBlocksQuery,
  };
}
```

### 7.2 Base Controller

**Файл:** `src/api/controllers/base.controller.ts`

```typescript
import type { Request, Response, NextFunction } from 'express';
import { ZodError, ZodSchema } from 'zod';
import logger from '../../utils/logger';

export class ApiError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
    public readonly code?: string
  ) {
    super(message);
    this.name = 'ApiError';
  }

  static badRequest(message: string, code?: string): ApiError {
    return new ApiError(400, message, code);
  }

  static notFound(message: string): ApiError {
    return new ApiError(404, message, 'NOT_FOUND');
  }

  static internal(message: string): ApiError {
    return new ApiError(500, message, 'INTERNAL_ERROR');
  }
}

export abstract class BaseController {
  protected validate<T>(schema: ZodSchema<T>, data: unknown): T {
    try {
      return schema.parse(data);
    } catch (error) {
      if (error instanceof ZodError) {
        throw ApiError.badRequest(
          error.errors.map((e) => e.message).join(', '),
          'VALIDATION_ERROR'
        );
      }
      throw error;
    }
  }

  protected success<T>(res: Response, data: T, statusCode = 200): void {
    res.status(statusCode).json({
      success: true,
      data,
    });
  }

  protected created<T>(res: Response, data: T): void {
    this.success(res, data, 201);
  }

  protected noContent(res: Response): void {
    res.status(204).send();
  }

  protected handleError(
    error: unknown,
    req: Request,
    res: Response,
    next: NextFunction
  ): void {
    if (error instanceof ApiError) {
      res.status(error.statusCode).json({
        success: false,
        error: {
          message: error.message,
          code: error.code,
        },
      });
      return;
    }

    const message = error instanceof Error ? error.message : 'Unknown error';
    logger.error(`Unhandled error in ${req.method} ${req.path}: ${message}`);

    res.status(500).json({
      success: false,
      error: {
        message: 'Internal server error',
        code: 'INTERNAL_ERROR',
      },
    });
  }
}
```

### 7.3 Stats Controller

**Файл:** `src/api/controllers/stats.controller.ts`

```typescript
import type { Request, Response } from 'express';
import { z } from 'zod';
import { BaseController } from './base.controller';
import type { GetPoolStatsQuery } from '../../features/stats/application/queries/get-pool-stats.query';
import type { GetMinerStatsQuery } from '../../features/stats/application/queries/get-miner-stats.query';
import type { GetBlocksQuery } from '../../features/stats/application/queries/get-blocks.query';

const GetMinerStatsSchema = z.object({
  minerId: z.string().min(1),
});

const GetBlocksSchema = z.object({
  limit: z.coerce.number().min(1).max(100).default(20),
  offset: z.coerce.number().min(0).default(0),
  minerId: z.string().optional(),
});

export class StatsController extends BaseController {
  constructor(
    private readonly getPoolStatsQuery: GetPoolStatsQuery,
    private readonly getMinerStatsQuery: GetMinerStatsQuery,
    private readonly getBlocksQuery: GetBlocksQuery
  ) {
    super();
  }

  async getPoolStats(req: Request, res: Response): Promise<void> {
    try {
      const stats = await this.getPoolStatsQuery.execute();
      this.success(res, this.serializePoolStats(stats));
    } catch (error) {
      this.handleError(error, req, res, () => {});
    }
  }

  async getMinerStats(req: Request, res: Response): Promise<void> {
    try {
      const { minerId } = this.validate(GetMinerStatsSchema, req.params);
      const result = await this.getMinerStatsQuery.execute(minerId);

      if (!result) {
        throw ApiError.notFound(`Miner not found: ${minerId}`);
      }

      this.success(res, this.serializeMinerStats(result));
    } catch (error) {
      this.handleError(error, req, res, () => {});
    }
  }

  async getBlocks(req: Request, res: Response): Promise<void> {
    try {
      const options = this.validate(GetBlocksSchema, req.query);
      const result = await this.getBlocksQuery.execute(options);
      this.success(res, this.serializeBlocks(result));
    } catch (error) {
      this.handleError(error, req, res, () => {});
    }
  }

  // Serializers convert bigint to string for JSON
  private serializePoolStats(stats: any) {
    return {
      ...stats,
      hashrate: stats.hashrate.toString(),
      totalPaid: stats.totalPaid.toString(),
      networkDifficulty: stats.networkDifficulty.toString(),
    };
  }

  private serializeMinerStats(result: any) {
    return {
      stats: {
        ...result.stats,
        hashrate: result.stats.hashrate.toString(),
        balance: result.stats.balance.toString(),
        totalPaid: result.stats.totalPaid.toString(),
        totalRewards: result.stats.totalRewards.toString(),
      },
      workers: result.workers.map((w: any) => ({
        ...w,
        hashrate: w.hashrate.toString(),
      })),
    };
  }

  private serializeBlocks(result: any) {
    return {
      ...result,
      blocks: result.blocks.map((b: any) => ({
        ...b,
        daaScore: b.daaScore.toString(),
        reward: b.reward.toString(),
      })),
    };
  }
}
```

### 7.4 Miners Controller

**Файл:** `src/api/controllers/miners.controller.ts`

```typescript
import type { Request, Response } from 'express';
import { z } from 'zod';
import { BaseController, ApiError } from './base.controller';
import type { IMinerRepository } from '../../features/miners/domain/repositories/miner.repository.interface';
import type { IPayoutRepository } from '../../features/payouts/domain/repositories/payout.repository.interface';

const GetMinerSchema = z.object({
  minerId: z.string().min(1),
});

const GetPayoutsSchema = z.object({
  limit: z.coerce.number().min(1).max(100).default(20),
  offset: z.coerce.number().min(0).default(0),
});

export class MinersController extends BaseController {
  constructor(
    private readonly minerRepo: IMinerRepository,
    private readonly payoutRepo: IPayoutRepository
  ) {
    super();
  }

  async getMiner(req: Request, res: Response): Promise<void> {
    try {
      const { minerId } = this.validate(GetMinerSchema, req.params);
      const miner = await this.minerRepo.findByMinerId(minerId);

      if (!miner) {
        throw ApiError.notFound(`Miner not found: ${minerId}`);
      }

      this.success(res, this.serializeMiner(miner));
    } catch (error) {
      this.handleError(error, req, res, () => {});
    }
  }

  async getMinerPayouts(req: Request, res: Response): Promise<void> {
    try {
      const { minerId } = this.validate(GetMinerSchema, req.params);
      const options = this.validate(GetPayoutsSchema, req.query);

      const payouts = await this.payoutRepo.findByMiner(minerId, options);

      this.success(
        res,
        payouts.map((p) => this.serializePayout(p))
      );
    } catch (error) {
      this.handleError(error, req, res, () => {});
    }
  }

  private serializeMiner(miner: any) {
    return {
      minerId: miner.getMinerId(),
      balance: miner.getBalance().toString(),
      totalPaid: miner.getTotalPaid().toString(),
      hasStealthAddress: miner.hasStealthAddress(),
    };
  }

  private serializePayout(payout: any) {
    return {
      id: payout.id,
      amount: payout.getAmount().toString(),
      txId: payout.getTxId(),
      status: payout.getStatusString(),
      payoutType: payout.getPayoutType().toString(),
      createdAt: payout.getCreatedAt(),
      completedAt: payout.getCompletedAt(),
    };
  }
}
```

### 7.5 Routes

**Файл:** `src/api/routes/stats.route.ts`

```typescript
import { Router } from 'express';
import type { StatsController } from '../controllers/stats.controller';

export function createStatsRouter(controller: StatsController): Router {
  const router = Router();

  router.get('/pool', (req, res) => controller.getPoolStats(req, res));
  router.get('/miner/:minerId', (req, res) => controller.getMinerStats(req, res));
  router.get('/blocks', (req, res) => controller.getBlocks(req, res));

  return router;
}
```

**Файл:** `src/api/routes/miners.route.ts`

```typescript
import { Router } from 'express';
import type { MinersController } from '../controllers/miners.controller';

export function createMinersRouter(controller: MinersController): Router {
  const router = Router();

  router.get('/:minerId', (req, res) => controller.getMiner(req, res));
  router.get('/:minerId/payouts', (req, res) => controller.getMinerPayouts(req, res));

  return router;
}
```

### 7.6 API Setup

**Файл:** `src/api/setup.ts`

```typescript
import express, { type Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { createApiContainer, type ApiContainer } from './container';
import { StatsController } from './controllers/stats.controller';
import { MinersController } from './controllers/miners.controller';
import { createStatsRouter } from './routes/stats.route';
import { createMinersRouter } from './routes/miners.route';
import { errorHandler } from './middleware/error-handler';
import type { INetworkAdapter } from '../features/blocks/domain/services/block-confirmation.service';

export function setupApi(
  app: Express,
  networkAdapter: INetworkAdapter
): ApiContainer {
  // Middleware
  app.use(helmet());
  app.use(cors());
  app.use(express.json());

  // Create container
  const container = createApiContainer(networkAdapter);

  // Create controllers
  const statsController = new StatsController(
    container.getPoolStatsQuery,
    container.getMinerStatsQuery,
    container.getBlocksQuery
  );

  const minersController = new MinersController(
    container.minerRepository,
    container.payoutRepository
  );

  // Mount routes
  app.use('/api/stats', createStatsRouter(statsController));
  app.use('/api/miners', createMinersRouter(minersController));

  // Error handler
  app.use(errorHandler);

  return container;
}
```

### 7.7 Error Handler Middleware

**Файл:** `src/api/middleware/error-handler.ts`

```typescript
import type { Request, Response, NextFunction } from 'express';
import { ApiError } from '../controllers/base.controller';
import logger from '../../utils/logger';

export function errorHandler(
  error: Error,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (error instanceof ApiError) {
    res.status(error.statusCode).json({
      success: false,
      error: {
        message: error.message,
        code: error.code,
      },
    });
    return;
  }

  logger.error(`Unhandled error: ${error.message}`, { stack: error.stack });

  res.status(500).json({
    success: false,
    error: {
      message: 'Internal server error',
      code: 'INTERNAL_ERROR',
    },
  });
}
```

## Файлы для создания

```
src/api/
├── container.ts
├── setup.ts
├── controllers/
│   ├── base.controller.ts
│   ├── stats.controller.ts
│   └── miners.controller.ts
├── routes/
│   ├── stats.route.ts
│   └── miners.route.ts
└── middleware/
    └── error-handler.ts
```

## Удалить после миграции

- Старые route файлы с бизнес-логикой
- Прямые SQL запросы в routes

## Критерии завершения

- [ ] ApiContainer для DI
- [ ] BaseController с validation и error handling
- [ ] StatsController (тонкий)
- [ ] MinersController (тонкий)
- [ ] Централизованная обработка ошибок
- [ ] Zod validation для всех inputs
- [ ] BigInt сериализация для JSON
- [ ] Все endpoints работают
- [ ] Swagger/OpenAPI документация (опционально)
