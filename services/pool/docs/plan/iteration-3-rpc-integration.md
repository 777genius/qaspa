# Iteration 3: RPC Integration

## Цель
Интегрировать пул с Qaspa нодой через wRPC/gRPC для получения block templates и отправки блоков.

## Scope
- Подключение к Qaspa ноде
- GetBlockTemplate / SubmitBlock
- Подписка на новые шаблоны
- Обработка Crescendo (mass поле)

## Prerequisites
- [x] Iteration 0 завершена
- [x] Iteration 1 завершена (WASM SDK)
- [x] Iteration 2 завершена (NetworkAdapter)
- [ ] Qaspa нода запущена (devnet)

---

## Задачи

### 3.1 Подключение wRPC клиента
**Acceptance Criteria**: Пул подключается к ноде и получает info

**Файл**: `src/network/qaspa-adapter.ts` (обновление)

```typescript
import { RpcClient, Encoding } from 'kaspa-wasm';

export class QaspaNetworkAdapter implements NetworkAdapter {
  private rpcClient: RpcClient | null = null;

  async connect(): Promise<void> {
    logger.info({ url: this.rpcUrl }, 'Connecting to Qaspa node via wRPC');

    this.rpcClient = new RpcClient({
      resolver: undefined, // Direct connection
      url: this.rpcUrl,
      encoding: Encoding.Borsh, // Более эффективный для production
      networkId: this.networkId,
    });

    // Event handlers
    this.rpcClient.addEventListener('connect', () => {
      logger.info('wRPC connected');
    });

    this.rpcClient.addEventListener('disconnect', () => {
      logger.warn('wRPC disconnected, will reconnect');
    });

    await this.rpcClient.connect();

    // Verify connection
    const serverInfo = await this.rpcClient.getServerInfo();
    logger.info({
      serverVersion: serverInfo.serverVersion,
      networkId: serverInfo.networkId,
      isSynced: serverInfo.isSynced,
    }, 'Connected to Qaspa node');
  }
}
```

---

### 3.2 Реализация GetBlockTemplate
**Acceptance Criteria**: Пул получает block templates с транзакциями

**Файл**: `src/pool/templates.ts`

```typescript
import { Mutex } from 'async-mutex';
import type { NetworkAdapter, BlockTemplate, Block } from '../network/types';
import type { Config } from '../config';
import logger from '../utils/logger';

export class TemplateManager {
  private currentTemplate: BlockTemplate | null = null;
  private templateMutex = new Mutex();
  private subscribers: Set<(template: BlockTemplate) => void> = new Set();

  constructor(
    private readonly network: NetworkAdapter,
    private readonly config: Config
  ) {}

  /**
   * Start fetching templates
   */
  async start(): Promise<void> {
    // Subscribe to new block templates from node
    this.network.subscribeBlockTemplates((template) => {
      this.handleNewTemplate(template);
    });

    // Fetch initial template
    await this.refreshTemplate();

    logger.info('TemplateManager started');
  }

  /**
   * Get current template
   */
  getCurrentTemplate(): BlockTemplate | null {
    return this.currentTemplate;
  }

  /**
   * Force refresh template
   */
  async refreshTemplate(): Promise<BlockTemplate> {
    const release = await this.templateMutex.acquire();

    try {
      const template = await this.network.getBlockTemplate(
        this.config.pool.address,
        this.config.pool.extraData
      );

      // Validate template
      this.validateTemplate(template);

      this.currentTemplate = template;
      return template;
    } finally {
      release();
    }
  }

  /**
   * Subscribe to template updates
   */
  subscribe(callback: (template: BlockTemplate) => void): () => void {
    this.subscribers.add(callback);
    return () => this.subscribers.delete(callback);
  }

  /**
   * Handle new template from node
   */
  private handleNewTemplate(template: BlockTemplate): void {
    this.validateTemplate(template);
    this.currentTemplate = template;

    // Notify subscribers
    for (const subscriber of this.subscribers) {
      try {
        subscriber(template);
      } catch (error) {
        logger.error({ error }, 'Template subscriber error');
      }
    }

    logger.debug({
      daaScore: template.block.header.daaScore.toString(),
      txCount: template.block.transactions.length,
    }, 'New block template received');
  }

  /**
   * Validate template - CRITICAL for Crescendo!
   */
  private validateTemplate(template: BlockTemplate): void {
    // Check if synced
    if (!template.isSynced) {
      logger.warn('Node is not synced, template may be stale');
    }

    // CRITICAL: Verify all transactions have mass
    for (let i = 0; i < template.block.transactions.length; i++) {
      const tx = template.block.transactions[i];

      if (tx.mass === undefined || tx.mass === null) {
        throw new Error(
          `Transaction ${i} missing mass field - CRITICAL for Crescendo!`
        );
      }

      if (tx.mass === 0n && i > 0) {
        // Coinbase (index 0) can have mass 0, others should not
        logger.warn(
          { txIndex: i },
          'Non-coinbase transaction has zero mass - may be rejected after Crescendo'
        );
      }
    }

    // Validate header
    if (!template.block.header.parentsByLevel?.length) {
      throw new Error('Block template has no parents');
    }
  }
}
```

---

### 3.3 Реализация SubmitBlock
**Acceptance Criteria**: Пул может отправить решённый блок

**Файл**: `src/pool/blocks.ts`

```typescript
import type { NetworkAdapter, Block, SubmitResult } from '../network/types';
import logger from '../utils/logger';
import { getRedis } from '../redis';

export class BlockSubmitter {
  private submittedBlocks = new Map<string, SubmitResult>();

  constructor(private readonly network: NetworkAdapter) {}

  /**
   * Submit a solved block to the network
   * CRITICAL: Must preserve mass field in transactions!
   */
  async submitBlock(block: Block, minerId: string): Promise<SubmitResult> {
    const blockHash = this.calculateBlockHash(block);

    // Check if already submitted
    if (this.submittedBlocks.has(blockHash)) {
      logger.warn({ blockHash }, 'Block already submitted');
      return this.submittedBlocks.get(blockHash)!;
    }

    // CRITICAL: Validate mass before submission
    this.validateMassFields(block);

    logger.info({
      blockHash,
      minerId,
      daaScore: block.header.daaScore.toString(),
      nonce: block.header.nonce.toString(),
    }, 'Submitting block');

    const result = await this.network.submitBlock(block);

    // Cache result
    this.submittedBlocks.set(blockHash, result);

    // Cleanup old entries
    if (this.submittedBlocks.size > 1000) {
      const oldestKey = this.submittedBlocks.keys().next().value;
      this.submittedBlocks.delete(oldestKey);
    }

    if (result.success) {
      logger.info({
        blockHash: result.blockHash,
        minerId,
      }, 'Block accepted!');

      // Store in Redis for tracking
      await this.storeBlockResult(result.blockHash!, minerId);
    } else {
      logger.error({
        blockHash,
        error: result.error,
      }, 'Block rejected');
    }

    return result;
  }

  /**
   * CRITICAL: Validate all transactions have mass
   */
  private validateMassFields(block: Block): void {
    for (let i = 0; i < block.transactions.length; i++) {
      const tx = block.transactions[i];

      if (tx.mass === undefined || tx.mass === null) {
        throw new Error(
          `Cannot submit block: transaction ${i} missing mass field. ` +
          'This will be rejected after Crescendo hardfork!'
        );
      }
    }
  }

  private calculateBlockHash(block: Block): string {
    // TODO: Implement proper hash calculation using WASM
    // For now, use header hash
    return `${block.header.hashMerkleRoot}-${block.header.nonce}`;
  }

  private async storeBlockResult(blockHash: string, minerId: string): Promise<void> {
    const redis = getRedis();
    await redis.hSet(`block:${blockHash}`, {
      minerId,
      timestamp: Date.now().toString(),
      status: 'accepted',
    });
  }
}
```

---

### 3.4 Подписка на новые шаблоны (Real-time)
**Acceptance Criteria**: Пул получает новые шаблоны в реальном времени

**Файл**: `src/network/qaspa-adapter.ts` (дополнение)

```typescript
export class QaspaNetworkAdapter implements NetworkAdapter {
  private templateCallbacks: ((template: BlockTemplate) => void)[] = [];
  private isSubscribed = false;
  private poolAddress: string = '';
  private extraData: string = '';

  /**
   * Set pool address and extra data for block templates
   * Must be called before subscribing to templates
   */
  setPoolConfig(poolAddress: string, extraData: string): void {
    this.poolAddress = poolAddress;
    this.extraData = extraData;
  }

  subscribeBlockTemplates(callback: (template: BlockTemplate) => void): void {
    this.templateCallbacks.push(callback);

    if (!this.isSubscribed && this.rpcClient) {
      this.startTemplateSubscription();
    }
  }

  private async startTemplateSubscription(): Promise<void> {
    if (!this.rpcClient || this.isSubscribed) return;

    this.isSubscribed = true;

    try {
      // Subscribe to new block templates
      await this.rpcClient.subscribeNewBlockTemplate(async () => {
        // When notified, fetch full template
        try {
          const template = await this.getBlockTemplate(
            this.poolAddress,
            this.extraData
          );

          // Notify all callbacks
          for (const callback of this.templateCallbacks) {
            try {
              callback(template);
            } catch (error) {
              logger.error({ error }, 'Template callback error');
            }
          }
        } catch (error) {
          logger.error({ error }, 'Failed to fetch new template');
        }
      });

      logger.info('Subscribed to new block templates');
    } catch (error) {
      this.isSubscribed = false;
      logger.error({ error }, 'Failed to subscribe to templates');
      throw error;
    }
  }
}
```

---

### 3.5 Reconnection logic
**Acceptance Criteria**: Пул автоматически переподключается при разрыве

**Файл**: `src/network/reconnect.ts`

```typescript
import logger from '../utils/logger';

export interface ReconnectOptions {
  maxRetries: number;
  initialDelay: number;
  maxDelay: number;
  backoffMultiplier: number;
}

const DEFAULT_OPTIONS: ReconnectOptions = {
  maxRetries: 10,
  initialDelay: 1000,
  maxDelay: 30000,
  backoffMultiplier: 2,
};

export async function withReconnect<T>(
  operation: () => Promise<T>,
  onReconnect: () => Promise<void>,
  options: Partial<ReconnectOptions> = {}
): Promise<T> {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  let retries = 0;
  let delay = opts.initialDelay;

  while (true) {
    try {
      return await operation();
    } catch (error) {
      retries++;

      if (retries > opts.maxRetries) {
        logger.error({
          retries,
          error,
        }, 'Max retries exceeded');
        throw error;
      }

      logger.warn({
        retries,
        delay,
        error,
      }, 'Operation failed, reconnecting');

      await sleep(delay);
      delay = Math.min(delay * opts.backoffMultiplier, opts.maxDelay);

      try {
        await onReconnect();
      } catch (reconnectError) {
        logger.error({ error: reconnectError }, 'Reconnect failed');
      }
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
```

---

### 3.6 Health Check и Prometheus Metrics
**Acceptance Criteria**: Мониторинг состояния пула через HTTP endpoint

**Файл**: `src/monitoring/health.ts`

```typescript
import express, { Router, Request, Response } from 'express';
import type { NetworkAdapter } from '../network/types';
import type { TemplateManager } from '../pool/templates';
import logger from '../utils/logger';

export interface HealthStatus {
  status: 'healthy' | 'degraded' | 'unhealthy';
  checks: {
    node: HealthCheck;
    database: HealthCheck;
    redis: HealthCheck;
    templates: HealthCheck;
  };
  uptime: number;
  version: string;
}

interface HealthCheck {
  status: 'ok' | 'warning' | 'error';
  message?: string;
  latencyMs?: number;
}

export class HealthMonitor {
  private startTime = Date.now();

  constructor(
    private readonly network: NetworkAdapter,
    private readonly templateManager: TemplateManager,
    private readonly version: string = '0.1.0'
  ) {}

  async getHealth(): Promise<HealthStatus> {
    const [nodeCheck, databaseCheck, redisCheck] = await Promise.all([
      this.checkNode(),
      this.checkDatabase(),
      this.checkRedis(),
    ]);

    const templateCheck = this.checkTemplates();

    const checks = {
      node: nodeCheck,
      database: databaseCheck,
      redis: redisCheck,
      templates: templateCheck,
    };

    const hasError = Object.values(checks).some((c) => c.status === 'error');
    const hasWarning = Object.values(checks).some((c) => c.status === 'warning');

    return {
      status: hasError ? 'unhealthy' : hasWarning ? 'degraded' : 'healthy',
      checks,
      uptime: Date.now() - this.startTime,
      version: this.version,
    };
  }

  private async checkNode(): Promise<HealthCheck> {
    const start = Date.now();
    try {
      const isReady = await this.network.isReady();
      return {
        status: isReady ? 'ok' : 'warning',
        message: isReady ? 'Node is synced' : 'Node is not synced',
        latencyMs: Date.now() - start,
      };
    } catch (error) {
      return {
        status: 'error',
        message: `Node unreachable: ${(error as Error).message}`,
        latencyMs: Date.now() - start,
      };
    }
  }

  private async checkDatabase(): Promise<HealthCheck> {
    const start = Date.now();
    try {
      const { query } = await import('../database');
      await query('SELECT 1');
      return {
        status: 'ok',
        message: 'Database connected',
        latencyMs: Date.now() - start,
      };
    } catch (error) {
      return {
        status: 'error',
        message: `Database error: ${(error as Error).message}`,
        latencyMs: Date.now() - start,
      };
    }
  }

  private async checkRedis(): Promise<HealthCheck> {
    const start = Date.now();
    try {
      const { getRedis } = await import('../redis');
      await getRedis().ping();
      return {
        status: 'ok',
        message: 'Redis connected',
        latencyMs: Date.now() - start,
      };
    } catch (error) {
      return {
        status: 'error',
        message: `Redis error: ${(error as Error).message}`,
        latencyMs: Date.now() - start,
      };
    }
  }

  private checkTemplates(): HealthCheck {
    const template = this.templateManager.getCurrentTemplate();
    if (!template) {
      return {
        status: 'warning',
        message: 'No block template available',
      };
    }

    const ageMs = Date.now() - template.timestamp;
    if (ageMs > 60000) {
      return {
        status: 'warning',
        message: `Template is stale (${Math.round(ageMs / 1000)}s old)`,
      };
    }

    return {
      status: 'ok',
      message: `Template daaScore: ${template.block.header.daaScore}`,
    };
  }

  createRouter(): Router {
    const router = Router();

    router.get('/health', async (_req: Request, res: Response) => {
      const health = await this.getHealth();
      const statusCode = health.status === 'healthy' ? 200 :
                         health.status === 'degraded' ? 200 : 503;
      res.status(statusCode).json(health);
    });

    router.get('/ready', async (_req: Request, res: Response) => {
      const health = await this.getHealth();
      if (health.status === 'unhealthy') {
        res.status(503).json({ ready: false });
      } else {
        res.status(200).json({ ready: true });
      }
    });

    router.get('/live', (_req: Request, res: Response) => {
      res.status(200).json({ alive: true });
    });

    return router;
  }
}
```

**Файл**: `src/monitoring/metrics.ts`

```typescript
import promClient from 'prom-client';

// Enable default metrics (CPU, memory, etc.)
promClient.collectDefaultMetrics({ prefix: 'qaspa_pool_' });

// Pool metrics
export const poolMetrics = {
  // Stratum connections
  connectedMiners: new promClient.Gauge({
    name: 'qaspa_pool_connected_miners',
    help: 'Number of currently connected miners',
  }),

  // Shares
  sharesTotal: new promClient.Counter({
    name: 'qaspa_pool_shares_total',
    help: 'Total number of shares submitted',
    labelNames: ['status'], // 'accepted', 'rejected', 'stale'
  }),

  // Blocks
  blocksFound: new promClient.Counter({
    name: 'qaspa_pool_blocks_found_total',
    help: 'Total number of blocks found',
    labelNames: ['status'], // 'accepted', 'rejected'
  }),

  // Hashrate
  poolHashrate: new promClient.Gauge({
    name: 'qaspa_pool_hashrate',
    help: 'Current pool hashrate',
  }),

  // Templates
  templateAge: new promClient.Gauge({
    name: 'qaspa_pool_template_age_seconds',
    help: 'Age of current block template in seconds',
  }),

  templateTransactions: new promClient.Gauge({
    name: 'qaspa_pool_template_transactions',
    help: 'Number of transactions in current template',
  }),

  // RPC latency
  rpcLatency: new promClient.Histogram({
    name: 'qaspa_pool_rpc_latency_seconds',
    help: 'RPC call latency in seconds',
    labelNames: ['method'],
    buckets: [0.01, 0.05, 0.1, 0.5, 1, 2, 5],
  }),

  // Node sync status
  nodeSynced: new promClient.Gauge({
    name: 'qaspa_pool_node_synced',
    help: 'Whether the node is synced (1) or not (0)',
  }),
};

export function getMetricsHandler() {
  return async (_req: Request, res: Response) => {
    res.set('Content-Type', promClient.register.contentType);
    res.end(await promClient.register.metrics());
  };
}

// Update template metrics periodically
export function startMetricsUpdater(templateManager: TemplateManager): void {
  setInterval(() => {
    const template = templateManager.getCurrentTemplate();
    if (template) {
      const ageSeconds = (Date.now() - template.timestamp) / 1000;
      poolMetrics.templateAge.set(ageSeconds);
      poolMetrics.templateTransactions.set(template.block.transactions.length);
    }
  }, 1000);
}
```

---

### 3.7 Интеграция в main
**Acceptance Criteria**: Entry point инициализирует все компоненты

**Файл**: `src/index.ts`

```typescript
import express from 'express';
import logger from './utils/logger';
import { loadConfig } from './config';
import { initDatabase, closeDatabase } from './database';
import { initRedis, closeRedis } from './redis';
import { QaspaNetworkAdapter } from './network/qaspa-adapter';
import { TemplateManager } from './pool/templates';
import { BlockSubmitter } from './pool/blocks';
import { HealthMonitor } from './monitoring/health';
import { getMetricsHandler, startMetricsUpdater } from './monitoring/metrics';
import { shutdownManager } from './utils/shutdown';

async function main(): Promise<void> {
  logger.info('Starting qaspa-pool...');

  const config = loadConfig();
  logger.info({ network: config.network.id }, 'Configuration loaded');

  // Initialize infrastructure
  await initDatabase(config);
  await initRedis(config);

  // Initialize network adapter
  const network = new QaspaNetworkAdapter({
    networkId: config.network.id,
    rpcUrl: config.network.wrpcUrl,
  });

  // Set pool configuration for block templates
  network.setPoolConfig(config.pool.address, config.pool.extraData);

  await network.connect();

  // Verify node is ready
  const isReady = await network.isReady();
  if (!isReady) {
    logger.warn('Node is not synced, waiting...');
    // TODO: Wait for sync
  }

  // Initialize pool components
  const templateManager = new TemplateManager(network, config);
  await templateManager.start();

  const blockSubmitter = new BlockSubmitter(network);

  // Initialize monitoring
  const healthMonitor = new HealthMonitor(network, templateManager);
  startMetricsUpdater(templateManager);

  // Start monitoring HTTP server
  const monitoringApp = express();
  monitoringApp.use(healthMonitor.createRouter());
  monitoringApp.get('/metrics', getMetricsHandler());

  const monitoringServer = monitoringApp.listen(
    config.monitoring.port,
    () => {
      logger.info(
        { port: config.monitoring.port },
        'Monitoring server started'
      );
    }
  );

  // Register cleanup handlers
  shutdownManager.register(async () => {
    await new Promise<void>((resolve) => monitoringServer.close(() => resolve()));
    logger.info('Monitoring server stopped');
  });

  shutdownManager.register(async () => {
    await network.disconnect();
  });

  shutdownManager.register(async () => {
    await closeRedis();
  });

  shutdownManager.register(async () => {
    await closeDatabase();
  });

  // Log current state
  const template = templateManager.getCurrentTemplate();
  if (template) {
    logger.info({
      daaScore: template.block.header.daaScore.toString(),
      txCount: template.block.transactions.length,
    }, 'Initial template received');
  }

  // TODO: Initialize Stratum server (Iteration 4)

  logger.info('qaspa-pool started successfully');
}

main().catch((error) => {
  logger.error({ error }, 'Failed to start qaspa-pool');
  process.exit(1);
});
```

---

### 3.7 Тестирование с реальной нодой
**Acceptance Criteria**: Пул работает с devnet нодой

```bash
# Запустить devnet (из testnet/compose)
docker compose -f docker-compose.devnet.yml up -d

# Запустить пул
cd services/pool
bun run dev

# Проверить логи
# Должно быть: "Initial template received" с daaScore
```

---

## Definition of Done

- [ ] wRPC клиент подключается к ноде
- [ ] GetBlockTemplate возвращает шаблон с транзакциями
- [ ] Все транзакции имеют mass поле (Crescendo validation)
- [ ] SubmitBlock работает (можно проверить с dummy block)
- [ ] Подписка на новые шаблоны работает
- [ ] Reconnection при разрыве соединения
- [ ] Health check endpoint `/health` возвращает статус компонентов
- [ ] Kubernetes probes `/ready` и `/live` работают
- [ ] Prometheus metrics доступны на `/metrics`
- [ ] Логи показывают статус ноды и шаблонов
- [ ] `bun run dev` работает с реальной devnet нодой

---

## Критические файлы

| Файл | Назначение |
|------|------------|
| `src/network/qaspa-adapter.ts` | wRPC подключение |
| `src/pool/templates.ts` | Block template management |
| `src/pool/blocks.ts` | Block submission |
| `src/network/reconnect.ts` | Reconnection logic |
| `src/monitoring/health.ts` | Health check endpoints |
| `src/monitoring/metrics.ts` | Prometheus metrics |
| `src/index.ts` | Entry point integration |

---

## Риски

| Риск | Митигация |
|------|-----------|
| wRPC несовместим с Qaspa | Проверить версии, использовать gRPC fallback |
| Mass поле теряется при маппинге | Строгая валидация, unit тесты |
| Нода не синхронизирована | Ждать sync, показывать warning |

---

## Зависимости
- **Qaspa**: `/rpc/core/src/api/rpc.rs` - RPC методы
- **Qaspa**: `/rpc/grpc/core/proto/rpc.proto` - gRPC схема
- **Qaspa**: `/docs/crescendo-guide.md` - Crescendo требования

---

## Следующая итерация
После завершения → [Iteration 4: Stratum Protocol](./iteration-4-stratum.md)
