# Iteration 2: Katpool Fork

## Цель
Форкнуть Katpool и адаптировать структуру под Qaspa, выделив Kaspa-specific код в абстракции.

## Scope
- Клонирование Katpool
- Анализ структуры и зависимостей
- Создание абстракций для network-specific кода
- Переименование и ребрендинг

## Prerequisites
- [x] Iteration 0 завершена
- [x] Iteration 1 завершена (WASM SDK готов)
- [ ] Katpool репозиторий изучен

---

## Задачи

### 2.1 Клонирование Katpool как upstream
**Acceptance Criteria**: Код Katpool доступен локально

```bash
cd /Users/belief/dev/projects/qaspa/services/pool

# Добавить Katpool как upstream
git remote add upstream https://github.com/argonmining/katpool-app.git
git fetch upstream

# Создать ветку от upstream
git checkout -b feature/katpool-base upstream/main

# Скопировать нужные файлы
# (не весь репозиторий, только src и конфиги)
```

**Важно**: НЕ делать полный merge, а выборочно копировать нужное.

---

### 2.2 Анализ структуры Katpool
**Acceptance Criteria**: Документирован список файлов для адаптации

**Ключевые компоненты Katpool**:

```
src/
├── stratum/
│   └── index.ts          # Stratum server - АДАПТИРОВАТЬ
├── pool/
│   ├── index.ts          # Pool coordinator - АДАПТИРОВАТЬ
│   ├── templates.ts      # Block templates - КРИТИЧНО (mass!)
│   └── shares.ts         # Share validation - АДАПТИРОВАТЬ
├── treasury/
│   └── index.ts          # Payments - РАСШИРИТЬ (stealth)
├── index.ts              # Entry point - АДАПТИРОВАТЬ
└── types/                # Types - ПЕРЕПИСАТЬ
```

**Kaspa-specific код (нужна абстракция)**:
- RPC клиент подключения
- Адреса (kaspa: prefix)
- Block/Transaction структуры
- PoW валидация

---

### 2.3 Создание абстракции NetworkAdapter
**Acceptance Criteria**: Network-specific код изолирован за интерфейсом

**Файл**: `src/network/types.ts`

```typescript
/**
 * Network adapter interface
 * Abstracts blockchain-specific operations
 */
export interface NetworkAdapter {
  /** Network identifier */
  readonly networkId: 'mainnet' | 'testnet' | 'devnet';

  /** Address prefix (qaspa:, qtest:, qdev:) */
  readonly addressPrefix: string;

  /** Connect to node */
  connect(): Promise<void>;

  /** Disconnect from node */
  disconnect(): Promise<void>;

  /** Check if connected and synced */
  isReady(): Promise<boolean>;

  /** Get block template for mining */
  getBlockTemplate(payAddress: string, extraData?: string): Promise<BlockTemplate>;

  /** Submit solved block */
  submitBlock(block: Block): Promise<SubmitResult>;

  /** Validate address format */
  validateAddress(address: string): boolean;

  /** Check if stealth address */
  isStealthAddress(address: string): boolean;

  /** Subscribe to new block templates */
  subscribeBlockTemplates(callback: (template: BlockTemplate) => void): void;
}

/**
 * Block template from node
 */
export interface BlockTemplate {
  block: Block;
  isSynced: boolean;
  timestamp: number;
}

/**
 * Block structure
 */
export interface Block {
  header: BlockHeader;
  transactions: Transaction[];
}

/**
 * Block header
 */
export interface BlockHeader {
  version: number;
  parentsByLevel: string[][];
  hashMerkleRoot: string;
  timestamp: bigint;
  bits: number;
  nonce: bigint;
  daaScore: bigint;
  blueWork: string;
  blueScore: bigint;
}

/**
 * Transaction input
 */
export interface TransactionInput {
  previousOutpoint: {
    transactionId: string;
    index: number;
  };
  signatureScript: string;
  sequence: bigint;
  sigOpCount: number;
}

/**
 * Transaction output
 */
export interface TransactionOutput {
  amount: bigint;
  scriptPublicKey: {
    version: number;
    script: string;
  };
}

/**
 * Transaction with mass (Crescendo critical!)
 */
export interface Transaction {
  version: number;
  inputs: TransactionInput[];
  outputs: TransactionOutput[];
  lockTime: bigint;
  subnetworkId: string;
  gas: bigint;
  payload: string;
  /** CRITICAL: Must preserve for Crescendo */
  mass: bigint;
}

/**
 * Submit block result
 */
export interface SubmitResult {
  success: boolean;
  blockHash?: string;
  error?: string;
}
```

---

### 2.4 Реализация QaspaNetworkAdapter
**Acceptance Criteria**: Adapter реализует интерфейс для Qaspa

**Файл**: `src/network/qaspa-adapter.ts`

```typescript
import type {
  NetworkAdapter,
  BlockTemplate,
  Block,
  SubmitResult,
  Transaction,
  TransactionInput,
  TransactionOutput
} from './types';
import { RpcClient } from '../wasm';
import logger from '../utils/logger';

export interface ReconnectConfig {
  maxRetries: number;
  initialDelayMs: number;
  maxDelayMs: number;
  backoffMultiplier: number;
}

const DEFAULT_RECONNECT_CONFIG: ReconnectConfig = {
  maxRetries: 10,
  initialDelayMs: 1000,
  maxDelayMs: 30000,
  backoffMultiplier: 2,
};

export class QaspaNetworkAdapter implements NetworkAdapter {
  readonly networkId: 'mainnet' | 'testnet' | 'devnet';
  readonly addressPrefix: string;

  private rpcClient: RpcClient | null = null;
  private readonly rpcUrl: string;
  private readonly reconnectConfig: ReconnectConfig;

  private isConnected = false;
  private isReconnecting = false;
  private shouldReconnect = true;
  private reconnectAttempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(config: QaspaNetworkConfig) {
    this.networkId = config.networkId;
    this.rpcUrl = config.rpcUrl;
    this.reconnectConfig = { ...DEFAULT_RECONNECT_CONFIG, ...config.reconnect };

    this.addressPrefix = {
      mainnet: 'qaspa:',
      testnet: 'qtest:',
      devnet: 'qdev:',
    }[config.networkId];
  }

  async connect(): Promise<void> {
    logger.info({ url: this.rpcUrl }, 'Connecting to Qaspa node');

    this.shouldReconnect = true;
    await this.doConnect();
  }

  private async doConnect(): Promise<void> {
    try {
      this.rpcClient = new RpcClient({
        url: this.rpcUrl,
        networkType: this.networkId,
      });

      // Set up event handlers before connecting
      this.rpcClient.on('disconnect', () => this.handleDisconnect());
      this.rpcClient.on('error', (error: Error) => {
        logger.error({ error: error.message }, 'RPC client error');
      });

      await this.rpcClient.connect();

      this.isConnected = true;
      this.reconnectAttempt = 0;
      logger.info('Connected to Qaspa node');
    } catch (error) {
      this.isConnected = false;
      throw error;
    }
  }

  private handleDisconnect(): void {
    this.isConnected = false;
    logger.warn('Disconnected from Qaspa node');

    if (this.shouldReconnect && !this.isReconnecting) {
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectAttempt >= this.reconnectConfig.maxRetries) {
      logger.error(
        { attempts: this.reconnectAttempt },
        'Max reconnection attempts reached'
      );
      return;
    }

    this.isReconnecting = true;
    const delay = Math.min(
      this.reconnectConfig.initialDelayMs *
        Math.pow(this.reconnectConfig.backoffMultiplier, this.reconnectAttempt),
      this.reconnectConfig.maxDelayMs
    );

    logger.info(
      { attempt: this.reconnectAttempt + 1, delayMs: delay },
      'Scheduling reconnection'
    );

    this.reconnectTimer = setTimeout(async () => {
      this.reconnectAttempt++;
      try {
        await this.doConnect();
        this.isReconnecting = false;
      } catch (error) {
        logger.warn(
          { attempt: this.reconnectAttempt, error: (error as Error).message },
          'Reconnection failed'
        );
        this.isReconnecting = false;
        this.scheduleReconnect();
      }
    }, delay);
  }

  async disconnect(): Promise<void> {
    logger.info('Gracefully disconnecting from Qaspa node');

    // Stop reconnection attempts
    this.shouldReconnect = false;
    this.isReconnecting = false;

    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    if (this.rpcClient) {
      try {
        await this.rpcClient.disconnect();
      } catch (error) {
        logger.warn(
          { error: (error as Error).message },
          'Error during disconnect'
        );
      }
      this.rpcClient = null;
    }

    this.isConnected = false;
    logger.info('Disconnected from Qaspa node');
  }

  /**
   * Check if currently connected
   */
  get connected(): boolean {
    return this.isConnected;
  }

  async isReady(): Promise<boolean> {
    if (!this.rpcClient) return false;

    try {
      const info = await this.rpcClient.getBlockDagInfo();
      return info.isSynced;
    } catch {
      return false;
    }
  }

  async getBlockTemplate(payAddress: string, extraData = ''): Promise<BlockTemplate> {
    if (!this.rpcClient) {
      throw new Error('Not connected to node');
    }

    const response = await this.rpcClient.getBlockTemplate({
      payAddress,
      extraData,
    });

    // CRITICAL: Preserve mass field for all transactions!
    return {
      block: this.mapRpcBlock(response.block),
      isSynced: response.isSynced,
      timestamp: Date.now(),
    };
  }

  async submitBlock(block: Block): Promise<SubmitResult> {
    if (!this.rpcClient) {
      throw new Error('Not connected to node');
    }

    try {
      // CRITICAL: Include mass in transactions!
      const response = await this.rpcClient.submitBlock({
        block: this.mapToRpcBlock(block),
        allowNonDaaBlocks: false,
      });

      return {
        success: true,
        blockHash: response.blockHash,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  validateAddress(address: string): boolean {
    if (this.isStealthAddress(address)) {
      return this.validateStealthAddress(address);
    }
    return address.startsWith(this.addressPrefix);
  }

  isStealthAddress(address: string): boolean {
    return address.startsWith('qs1') || address.startsWith('qstest1');
  }

  subscribeBlockTemplates(callback: (template: BlockTemplate) => void): void {
    if (!this.rpcClient) {
      throw new Error('Not connected to node');
    }

    this.rpcClient.subscribeNewBlockTemplate((template) => {
      callback({
        block: this.mapRpcBlock(template.block),
        isSynced: template.isSynced,
        timestamp: Date.now(),
      });
    });
  }

  private validateStealthAddress(address: string): boolean {
    // TODO: Implement bech32m validation
    const prefix = address.startsWith('qstest1') ? 'qstest1' : 'qs1';
    return address.length > prefix.length + 10;
  }

  /**
   * Map RPC block response to internal Block type
   * NOTE: RPC responses use snake_case, internal types use camelCase
   */
  private mapRpcBlock(rpcBlock: RpcBlockResponse): Block {
    return {
      header: {
        version: rpcBlock.header.version,
        parentsByLevel: rpcBlock.header.parents_by_level,
        hashMerkleRoot: rpcBlock.header.hash_merkle_root,
        timestamp: BigInt(rpcBlock.header.timestamp),
        bits: rpcBlock.header.bits,
        nonce: BigInt(rpcBlock.header.nonce),
        daaScore: BigInt(rpcBlock.header.daa_score),
        blueWork: rpcBlock.header.blue_work,
        blueScore: BigInt(rpcBlock.header.blue_score),
      },
      transactions: rpcBlock.transactions.map((tx) => ({
        version: tx.version,
        inputs: tx.inputs.map((input) => ({
          previousOutpoint: {
            transactionId: input.previous_outpoint.transaction_id,
            index: input.previous_outpoint.index,
          },
          signatureScript: input.signature_script,
          sequence: BigInt(input.sequence),
          sigOpCount: input.sig_op_count,
        })),
        outputs: tx.outputs.map((output) => ({
          amount: BigInt(output.amount),
          scriptPublicKey: {
            version: output.script_public_key.version,
            script: output.script_public_key.script,
          },
        })),
        lockTime: BigInt(tx.lock_time),
        subnetworkId: tx.subnetwork_id,
        gas: BigInt(tx.gas),
        payload: tx.payload,
        // CRITICAL: Preserve mass!
        mass: BigInt(tx.mass),
      })),
    };
  }

  /**
   * Map internal Block type to RPC request format
   * NOTE: RPC requests use snake_case
   */
  private mapToRpcBlock(block: Block): RpcBlockRequest {
    return {
      header: {
        version: block.header.version,
        parents_by_level: block.header.parentsByLevel,
        hash_merkle_root: block.header.hashMerkleRoot,
        timestamp: block.header.timestamp.toString(),
        bits: block.header.bits,
        nonce: block.header.nonce.toString(),
        daa_score: block.header.daaScore.toString(),
        blue_work: block.header.blueWork,
        blue_score: block.header.blueScore.toString(),
      },
      // CRITICAL: Include mass in transactions!
      transactions: block.transactions.map((tx) => ({
        version: tx.version,
        inputs: tx.inputs.map((input) => ({
          previous_outpoint: {
            transaction_id: input.previousOutpoint.transactionId,
            index: input.previousOutpoint.index,
          },
          signature_script: input.signatureScript,
          sequence: input.sequence.toString(),
          sig_op_count: input.sigOpCount,
        })),
        outputs: tx.outputs.map((output) => ({
          amount: output.amount.toString(),
          script_public_key: {
            version: output.scriptPublicKey.version,
            script: output.scriptPublicKey.script,
          },
        })),
        lock_time: tx.lockTime.toString(),
        subnetwork_id: tx.subnetworkId,
        gas: tx.gas.toString(),
        payload: tx.payload,
        mass: tx.mass.toString(), // CRITICAL!
      })),
    };
  }
}

/**
 * RPC Block Response types (snake_case from RPC)
 * These match the JSON structure from Qaspa node
 */
interface RpcBlockResponse {
  header: {
    version: number;
    parents_by_level: string[][];
    hash_merkle_root: string;
    timestamp: string;
    bits: number;
    nonce: string;
    daa_score: string;
    blue_work: string;
    blue_score: string;
  };
  transactions: Array<{
    version: number;
    inputs: Array<{
      previous_outpoint: { transaction_id: string; index: number };
      signature_script: string;
      sequence: string;
      sig_op_count: number;
    }>;
    outputs: Array<{
      amount: string;
      script_public_key: { version: number; script: string };
    }>;
    lock_time: string;
    subnetwork_id: string;
    gas: string;
    payload: string;
    mass: string;
  }>;
}

/**
 * RPC Block Request types (snake_case for RPC)
 */
interface RpcBlockRequest {
  header: {
    version: number;
    parents_by_level: string[][];
    hash_merkle_root: string;
    timestamp: string;
    bits: number;
    nonce: string;
    daa_score: string;
    blue_work: string;
    blue_score: string;
  };
  transactions: Array<{
    version: number;
    inputs: Array<{
      previous_outpoint: { transaction_id: string; index: number };
      signature_script: string;
      sequence: string;
      sig_op_count: number;
    }>;
    outputs: Array<{
      amount: string;
      script_public_key: { version: number; script: string };
    }>;
    lock_time: string;
    subnetwork_id: string;
    gas: string;
    payload: string;
    mass: string;
  }>;
}

export interface QaspaNetworkConfig {
  networkId: 'mainnet' | 'testnet' | 'devnet';
  rpcUrl: string;
  reconnect?: Partial<ReconnectConfig>;
}
```

---

### 2.5 Адаптация Config
**Acceptance Criteria**: Конфигурация поддерживает Qaspa параметры

**Файл**: `src/config/index.ts`

```typescript
import { z } from 'zod';
import dotenv from 'dotenv';
import logger from '../utils/logger';

dotenv.config();

const configSchema = z.object({
  // Environment
  nodeEnv: z.enum(['development', 'production', 'test']).default('development'),

  // Network
  network: z.object({
    id: z.enum(['mainnet', 'testnet', 'devnet']).default('devnet'),
    grpcUrl: z.string().url(),
    wrpcUrl: z.string().url(),
  }),

  // Pool
  pool: z.object({
    address: z.string().min(1),
    feePercent: z.number().min(0).max(100).default(1.0),
    extraData: z.string().max(128).default('qaspa-pool'),
    stealthPayoutsEnabled: z.boolean().default(true),
  }),

  // Stratum
  stratum: z.object({
    port: z.number().int().positive().default(3333),
    vardiffPort: z.number().int().positive().default(3334),
    initialDifficulty: z.number().positive().default(512),
    sharesPerMinute: z.number().positive().default(10),
    maxConnections: z.number().positive().default(10000),
  }),

  // Database
  database: z.object({
    url: z.string().url(),
    poolSize: z.number().int().positive().default(10),
  }),

  // Redis
  redis: z.object({
    url: z.string().url(),
  }),

  // Monitoring
  monitoring: z.object({
    enabled: z.boolean().default(true),
    port: z.number().int().positive().default(9300),
  }),
});

export type Config = z.infer<typeof configSchema>;

export function loadConfig(): Config {
  const rawConfig = {
    nodeEnv: process.env.NODE_ENV,
    network: {
      id: process.env.NETWORK_ID,
      grpcUrl: process.env.QASPA_GRPC_URL,
      wrpcUrl: process.env.QASPA_WRPC_URL,
    },
    pool: {
      address: process.env.POOL_ADDRESS,
      feePercent: process.env.POOL_FEE_PERCENT
        ? parseFloat(process.env.POOL_FEE_PERCENT)
        : undefined,
      extraData: process.env.POOL_EXTRA_DATA,
      stealthPayoutsEnabled: process.env.STEALTH_PAYOUTS_ENABLED === 'true',
    },
    stratum: {
      port: process.env.STRATUM_PORT ? parseInt(process.env.STRATUM_PORT, 10) : undefined,
      vardiffPort: process.env.STRATUM_VARDIFF_PORT
        ? parseInt(process.env.STRATUM_VARDIFF_PORT, 10)
        : undefined,
      initialDifficulty: process.env.STRATUM_INITIAL_DIFFICULTY
        ? parseInt(process.env.STRATUM_INITIAL_DIFFICULTY, 10)
        : undefined,
      sharesPerMinute: process.env.STRATUM_SHARES_PER_MIN
        ? parseInt(process.env.STRATUM_SHARES_PER_MIN, 10)
        : undefined,
      maxConnections: process.env.STRATUM_MAX_CONNECTIONS
        ? parseInt(process.env.STRATUM_MAX_CONNECTIONS, 10)
        : undefined,
    },
    database: {
      url: process.env.DATABASE_URL,
      poolSize: process.env.DATABASE_POOL_SIZE
        ? parseInt(process.env.DATABASE_POOL_SIZE, 10)
        : undefined,
    },
    redis: {
      url: process.env.REDIS_URL,
    },
    monitoring: {
      enabled: process.env.MONITORING_ENABLED !== 'false',
      port: process.env.MONITORING_PORT
        ? parseInt(process.env.MONITORING_PORT, 10)
        : undefined,
    },
  };

  const result = configSchema.safeParse(rawConfig);

  if (!result.success) {
    logger.error({ errors: result.error.flatten() }, 'Invalid configuration');
    throw new Error('Invalid configuration');
  }

  return result.data;
}
```

---

### 2.6 Переименование и ребрендинг
**Acceptance Criteria**: Все упоминания Kaspa/Katpool заменены на Qaspa

**Checklist**:
- [ ] package.json: name → "qaspa-pool"
- [ ] README.md: описание Qaspa
- [ ] Логи: "qaspa-pool" вместо "katpool"
- [ ] Комментарии: обновить
- [ ] Docker images: qaspa/pool

---

### 2.7 Database модуль
**Acceptance Criteria**: PostgreSQL подключение работает

**Файл**: `src/database/index.ts`

```typescript
import { Pool, PoolClient } from 'pg';
import type { Config } from '../config';
import logger from '../utils/logger';

let pool: Pool | null = null;

export async function initDatabase(config: Config): Promise<void> {
  pool = new Pool({
    connectionString: config.database.url,
    max: config.database.poolSize,
  });

  // Test connection
  const client = await pool.connect();
  try {
    await client.query('SELECT 1');
    logger.info('Database connection established');
  } finally {
    client.release();
  }
}

export async function getClient(): Promise<PoolClient> {
  if (!pool) {
    throw new Error('Database not initialized');
  }
  return pool.connect();
}

export async function query<T>(sql: string, params?: any[]): Promise<T[]> {
  const client = await getClient();
  try {
    const result = await client.query(sql, params);
    return result.rows as T[];
  } finally {
    client.release();
  }
}

export async function closeDatabase(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
```

---

### 2.8 Redis модуль
**Acceptance Criteria**: Redis подключение работает

**Файл**: `src/redis/index.ts`

```typescript
import { createClient, RedisClientType } from 'redis';
import type { Config } from '../config';
import logger from '../utils/logger';

let client: RedisClientType | null = null;

export async function initRedis(config: Config): Promise<void> {
  client = createClient({
    url: config.redis.url,
  });

  client.on('error', (err) => {
    logger.error({ error: err }, 'Redis error');
  });

  await client.connect();
  logger.info('Redis connection established');
}

export function getRedis(): RedisClientType {
  if (!client) {
    throw new Error('Redis not initialized');
  }
  return client;
}

export async function closeRedis(): Promise<void> {
  if (client) {
    await client.quit();
    client = null;
  }
}
```

---

## Definition of Done

- [ ] Katpool проанализирован, ключевые файлы идентифицированы
- [ ] NetworkAdapter интерфейс создан
- [ ] QaspaNetworkAdapter реализован
- [ ] Reconnect logic с exponential backoff
- [ ] Graceful disconnect останавливает reconnect и освобождает ресурсы
- [ ] Config модуль с Zod валидацией
- [ ] Database модуль работает
- [ ] Redis модуль работает
- [ ] Все Kaspa упоминания заменены на Qaspa
- [ ] `bun run dev` запускается без ошибок
- [ ] Типы компилируются (`bun run build`)

---

## Критические файлы

| Файл | Назначение |
|------|------------|
| `src/network/types.ts` | Интерфейс NetworkAdapter |
| `src/network/qaspa-adapter.ts` | Реализация для Qaspa |
| `src/config/index.ts` | Конфигурация с валидацией |
| `src/database/index.ts` | PostgreSQL подключение |
| `src/redis/index.ts` | Redis подключение |

---

## Риски

| Риск | Митигация |
|------|-----------|
| Katpool сильно связан с Kaspa | Постепенная абстракция, не всё сразу |
| Типы несовместимы | Создать маппинг слой |
| Версии зависимостей конфликтуют | Lockfile, проверка совместимости |

---

## Следующая итерация
После завершения → [Iteration 3: RPC Integration](./iteration-3-rpc-integration.md)
