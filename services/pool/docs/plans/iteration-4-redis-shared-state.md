# Iteration 4: Redis Shared State for Multi-Instance

**Цель:** Подготовить пул к горизонтальному масштабированию (несколько инстансов за load balancer).

**Оценка времени:** ~14-18 часов

---

## Обзор проблем

### Текущее состояние (Single Instance)

```
┌─────────────────────────────────────────────────────────────┐
│                      Pool Instance                          │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │  jobCache   │  │  banList    │  │  shareHistory       │  │
│  │  (Map)      │  │  (Map)      │  │  (Map)              │  │
│  └─────────────┘  └─────────────┘  └─────────────────────┘  │
│  ┌─────────────┐  ┌─────────────────────────────────────┐   │
│  │  txMutex    │  │  extranonce1 counter (local)       │   │
│  │  (local)    │  │                                     │   │
│  └─────────────┘  └─────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
```

### Целевое состояние (Multi-Instance)

```
┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│  Instance A  │     │  Instance B  │     │  Instance N  │
│  (id: "a")   │     │  (id: "b")   │     │  (id: "n")   │
└──────┬───────┘     └──────┬───────┘     └──────┬───────┘
       │                    │                    │
       └────────────────────┼────────────────────┘
                            │
                    ┌───────▼───────┐
                    │     Redis     │
                    │  ┌─────────┐  │
                    │  │ jobs:*  │  │  ← Job Cache
                    │  │ bans:*  │  │  ← Ban List
                    │  │ rates:* │  │  ← Rate Limiting (по IP)
                    │  │ locks:* │  │  ← Distributed Locks
                    │  │ pubsub  │  │  ← Stale notifications
                    │  └─────────┘  │
                    └───────────────┘
```

---

## Phase 0: Instance Identity (~1h)

### 0.1 Проблема

При multi-instance нужны уникальные идентификаторы:
- `connectionId` должен быть уникален глобально, не только на instance
- `extranonce1` не должен коллизировать между instances

### 0.2 Решение

**Новый файл:** `src/instance-identity.ts`

```typescript
import { randomBytes } from 'crypto';
import logger from './utils/logger';

// Instance ID: 2 символа hex (256 вариантов достаточно для пула)
let instanceId: string;

/**
 * Initialize instance identity
 * Use env var if provided (for predictable testing), otherwise generate
 */
export function initInstanceId(): string {
  instanceId = process.env.INSTANCE_ID ?? randomBytes(1).toString('hex');
  logger.info(`Instance ID initialized: ${instanceId}`);
  return instanceId;
}

export function getInstanceId(): string {
  if (!instanceId) {
    throw new Error('Instance ID not initialized. Call initInstanceId() first.');
  }
  return instanceId;
}

/**
 * Generate globally unique connection ID
 * Format: {instanceId}:conn_{timestamp}_{random}
 */
let connectionCounter = 0;
export function generateConnectionId(): string {
  connectionCounter++;
  return `${getInstanceId()}:conn_${connectionCounter}`;
}

/**
 * Generate instance-prefixed extranonce1
 * Format: {instanceId}{localCounter} = 4 bytes hex
 * Instance gets 2 hex chars, counter gets 2 hex chars (256 connections per instance)
 *
 * Для больших пулов можно расширить до 8 hex chars (4 bytes)
 */
let extranonce1Counter = 0;
export function generateExtranonce1(): string {
  extranonce1Counter = (extranonce1Counter + 1) % 256;
  const counterHex = extranonce1Counter.toString(16).padStart(2, '0');
  return `${getInstanceId()}${counterHex}`;
}
```

### 0.3 Интеграция

**Изменения в:** `src/index.ts`

```typescript
import { initInstanceId } from './instance-identity';

async function main() {
  initInstanceId();
  // ... rest of initialization
}
```

**Изменения в:** `src/stratum/connection.ts`

```typescript
import { generateConnectionId, generateExtranonce1 } from '../instance-identity';

export class StratumConnection {
  constructor(...) {
    this.connectionId = generateConnectionId();
    this.extranonce1 = generateExtranonce1();
  }
}
```

---

## Phase 1: Redis Job Cache (~4h)

### 1.1 Проблема

`ShareValidator.jobCache` хранит jobs локально. При load balancing:
- Miner подключается к Instance A, получает job
- Submit идёт на Instance B → "Job not found" error

### 1.2 Решение с Pub/Sub

**Новый файл:** `src/stratum/redis-job-cache.ts`

```typescript
import { getRedis, isRedisInitialized } from '../redis';
import logger from '../utils/logger';
import { getInstanceId } from '../instance-identity';

export interface JobInfo {
  prePoWHash: string;
  bits: number;
  timestamp: bigint;
  isStale: boolean;
  instanceId: string; // Какой instance создал job
}

const JOB_PREFIX = 'job:';
const JOB_TTL_SECONDS = 300; // 5 minutes
const STALE_CHANNEL = 'jobs:stale';

// Local cache for Redis fallback
const localCache = new Map<string, JobInfo>();
const MAX_LOCAL_CACHE = 100;

/**
 * Redis-backed job cache for multi-instance support
 */
export class RedisJobCache {
  private subscriber: ReturnType<typeof getRedis> | null = null;
  private onStaleCallback: ((jobId: string | null) => void) | null = null;

  /**
   * Initialize Pub/Sub subscriber for stale notifications
   */
  async initSubscriber(onStale: (jobId: string | null) => void): Promise<void> {
    if (!isRedisInitialized()) return;

    this.onStaleCallback = onStale;

    // Create separate connection for subscriber (Redis requirement)
    const redis = getRedis();
    this.subscriber = redis.duplicate();
    await this.subscriber.connect();

    await this.subscriber.subscribe(STALE_CHANNEL, (message) => {
      if (this.onStaleCallback) {
        // message = 'all' for all jobs, or specific jobId
        this.onStaleCallback(message === 'all' ? null : message);
      }
    });

    logger.info('Redis job cache Pub/Sub subscriber initialized');
  }

  /**
   * Store job in Redis
   */
  async setJob(jobId: string, info: JobInfo): Promise<void> {
    // Always store locally as fallback
    localCache.set(jobId, info);
    this.cleanupLocalCache();

    if (!isRedisInitialized()) {
      return;
    }

    try {
      const redis = getRedis();
      const key = JOB_PREFIX + jobId;

      await redis.hSet(key, {
        prePoWHash: info.prePoWHash,
        bits: String(info.bits),
        timestamp: info.timestamp.toString(),
        isStale: info.isStale ? '1' : '0',
        instanceId: info.instanceId,
      });

      await redis.expire(key, JOB_TTL_SECONDS);
    } catch (error) {
      logger.warn(`Redis setJob failed, using local cache: ${String(error)}`);
    }
  }

  /**
   * Get job from Redis (with local fallback)
   */
  async getJob(jobId: string): Promise<JobInfo | null> {
    // Try Redis first
    if (isRedisInitialized()) {
      try {
        const redis = getRedis();
        const key = JOB_PREFIX + jobId;
        const data = await redis.hGetAll(key);

        if (data.prePoWHash) {
          return {
            prePoWHash: data.prePoWHash,
            bits: parseInt(data.bits, 10),
            timestamp: BigInt(data.timestamp),
            isStale: data.isStale === '1',
            instanceId: data.instanceId,
          };
        }
      } catch (error) {
        logger.warn(`Redis getJob failed, trying local cache: ${String(error)}`);
      }
    }

    // Fallback to local cache
    return localCache.get(jobId) ?? null;
  }

  /**
   * Mark single job as stale (via Pub/Sub)
   */
  async markStale(jobId: string): Promise<void> {
    // Mark locally first
    const local = localCache.get(jobId);
    if (local) {
      local.isStale = true;
    }

    if (!isRedisInitialized()) return;

    try {
      const redis = getRedis();
      const key = JOB_PREFIX + jobId;
      await redis.hSet(key, 'isStale', '1');
      // Notify other instances
      await redis.publish(STALE_CHANNEL, jobId);
    } catch (error) {
      logger.warn(`Redis markStale failed: ${String(error)}`);
    }
  }

  /**
   * Mark ALL jobs as stale (new block found)
   * Uses Pub/Sub instead of SCAN for efficiency
   */
  async markAllStale(): Promise<void> {
    // Mark all local jobs stale
    for (const job of localCache.values()) {
      job.isStale = true;
    }

    if (!isRedisInitialized()) return;

    try {
      const redis = getRedis();
      // Broadcast to all instances
      await redis.publish(STALE_CHANNEL, 'all');
      logger.debug('Published stale notification to all instances');
    } catch (error) {
      logger.warn(`Redis markAllStale publish failed: ${String(error)}`);
    }
  }

  /**
   * Handle stale notification from Pub/Sub
   */
  handleStaleNotification(jobId: string | null): void {
    if (jobId === null) {
      // Mark all local jobs stale
      for (const job of localCache.values()) {
        job.isStale = true;
      }
    } else {
      const job = localCache.get(jobId);
      if (job) {
        job.isStale = true;
      }
    }
  }

  /**
   * Cleanup subscriber on shutdown
   */
  async shutdown(): Promise<void> {
    if (this.subscriber) {
      await this.subscriber.unsubscribe(STALE_CHANNEL);
      await this.subscriber.quit();
      this.subscriber = null;
    }
  }

  private cleanupLocalCache(): void {
    if (localCache.size > MAX_LOCAL_CACHE) {
      const keysToDelete = Array.from(localCache.keys()).slice(0, localCache.size - MAX_LOCAL_CACHE);
      for (const key of keysToDelete) {
        localCache.delete(key);
      }
    }
  }
}

// Singleton instance
export const redisJobCache = new RedisJobCache();
```

### 1.3 Интеграция в ShareValidator

**Изменения в:** `src/stratum/shares.ts`

```typescript
import { redisJobCache, type JobInfo } from './redis-job-cache';
import { getInstanceId } from '../instance-identity';

export class ShareValidator {
  async init(): Promise<void> {
    // Subscribe to stale notifications
    await redisJobCache.initSubscriber((jobId) => {
      redisJobCache.handleStaleNotification(jobId);
    });
  }

  async registerJob(jobId: string, prePoWHash: string, bits: number): Promise<void> {
    const info: JobInfo = {
      prePoWHash,
      bits,
      timestamp: BigInt(Date.now()),
      isStale: false,
      instanceId: getInstanceId(),
    };
    await redisJobCache.setJob(jobId, info);
  }

  async getJob(jobId: string): Promise<JobInfo | null> {
    return redisJobCache.getJob(jobId);
  }

  async markStale(jobId: string): Promise<void> {
    await redisJobCache.markStale(jobId);
  }

  async markAllStale(): Promise<void> {
    await redisJobCache.markAllStale();
  }
}
```

---

## Phase 2: Redis Ban List (~2h)

### 2.1 Проблема

`ConnectionProtection.banList` хранит баны локально. Banned IP может переподключиться к другому instance.

### 2.2 Решение

**Новый файл:** `src/stratum/redis-ban-list.ts`

```typescript
import { getRedis, isRedisInitialized } from '../redis';
import logger from '../utils/logger';

const BAN_PREFIX = 'ban:';

export interface BanEntry {
  reason: string;
  bannedAt: number;
  expiresAt: number;
  bannedBy: string; // instance ID
}

// Local cache for fast lookups and Redis fallback
const localBanCache = new Map<string, BanEntry>();

export class RedisBanList {
  /**
   * Ban an IP address
   */
  async ban(ip: string, reason: string, durationMs: number, instanceId: string): Promise<void> {
    const now = Date.now();
    const entry: BanEntry = {
      reason,
      bannedAt: now,
      expiresAt: now + durationMs,
      bannedBy: instanceId,
    };

    // Always cache locally
    localBanCache.set(ip, entry);

    if (!isRedisInitialized()) {
      logger.warn('Redis not initialized, ban stored locally only');
      return;
    }

    try {
      const redis = getRedis();
      const key = BAN_PREFIX + ip;

      await redis.hSet(key, {
        reason,
        bannedAt: String(now),
        expiresAt: String(entry.expiresAt),
        bannedBy: instanceId,
      });

      // TTL slightly longer than ban duration for cleanup
      await redis.expire(key, Math.ceil(durationMs / 1000) + 60);

      logger.info(`IP ${ip} banned for ${String(durationMs)}ms: ${reason}`);
    } catch (error) {
      logger.warn(`Redis ban failed, using local cache: ${String(error)}`);
    }
  }

  /**
   * Check if IP is banned (local cache first, then Redis)
   */
  async isBanned(ip: string): Promise<boolean> {
    // Check local cache first (fast path)
    const localBan = localBanCache.get(ip);
    if (localBan) {
      if (Date.now() < localBan.expiresAt) {
        return true;
      }
      // Expired locally, remove
      localBanCache.delete(ip);
    }

    if (!isRedisInitialized()) {
      return false;
    }

    try {
      const redis = getRedis();
      const key = BAN_PREFIX + ip;
      const data = await redis.hGetAll(key);

      if (!data.expiresAt) {
        return false;
      }

      const expiresAt = parseInt(data.expiresAt, 10);
      if (Date.now() >= expiresAt) {
        // Expired, clean up
        await redis.del(key);
        return false;
      }

      // Cache locally for fast subsequent checks
      localBanCache.set(ip, {
        reason: data.reason,
        bannedAt: parseInt(data.bannedAt, 10),
        expiresAt,
        bannedBy: data.bannedBy,
      });

      return true;
    } catch (error) {
      logger.warn(`Redis isBanned check failed: ${String(error)}`);
      return false;
    }
  }

  /**
   * Unban an IP
   */
  async unban(ip: string): Promise<boolean> {
    localBanCache.delete(ip);

    if (!isRedisInitialized()) {
      return false;
    }

    try {
      const redis = getRedis();
      const deleted = await redis.del(BAN_PREFIX + ip);
      return deleted > 0;
    } catch (error) {
      logger.warn(`Redis unban failed: ${String(error)}`);
      return false;
    }
  }

  /**
   * Get ban info (for admin API)
   */
  async getBanInfo(ip: string): Promise<BanEntry | null> {
    // Check local first
    const local = localBanCache.get(ip);
    if (local && Date.now() < local.expiresAt) {
      return local;
    }

    if (!isRedisInitialized()) {
      return null;
    }

    try {
      const redis = getRedis();
      const data = await redis.hGetAll(BAN_PREFIX + ip);

      if (!data.reason) {
        return null;
      }

      return {
        reason: data.reason,
        bannedAt: parseInt(data.bannedAt, 10),
        expiresAt: parseInt(data.expiresAt, 10),
        bannedBy: data.bannedBy,
      };
    } catch (error) {
      logger.warn(`Redis getBanInfo failed: ${String(error)}`);
      return null;
    }
  }
}

export const redisBanList = new RedisBanList();
```

---

## Phase 3: Redis Rate Limiting (~3h)

### 3.1 Проблема

`shareHistory` для rate limiting привязан к `connectionId`. Это неправильно:
- Miner может обойти лимит переподключаясь
- При multi-instance connectionId не уникален

### 3.2 Решение: Rate limiting по IP

**Новый файл:** `src/stratum/redis-rate-limiter.ts`

```typescript
import { getRedis, isRedisInitialized } from '../redis';
import logger from '../utils/logger';

const RATE_PREFIX = 'rate:';
const WINDOW_SECONDS = 60;

export interface RateLimitResult {
  allowed: boolean;
  totalShares: number;
  invalidShares: number;
  invalidPercent: number;
  limit: number;
}

// Local fallback counters
const localRates = new Map<string, { total: number; invalid: number; windowStart: number }>();

export class RedisRateLimiter {
  constructor(
    private readonly maxSharesPerSecond: number,
    private readonly maxInvalidSharesPercent: number
  ) {}

  /**
   * Record a share and check rate limit
   * Rate limiting is per IP address (not per connection)
   */
  async recordShare(ip: string, isValid: boolean): Promise<RateLimitResult> {
    const maxShares = this.maxSharesPerSecond * WINDOW_SECONDS;

    // Try Redis first
    if (isRedisInitialized()) {
      try {
        return await this.recordShareRedis(ip, isValid, maxShares);
      } catch (error) {
        logger.warn(`Redis rate limit failed, using local: ${String(error)}`);
      }
    }

    // Local fallback
    return this.recordShareLocal(ip, isValid, maxShares);
  }

  private async recordShareRedis(ip: string, isValid: boolean, maxShares: number): Promise<RateLimitResult> {
    const redis = getRedis();
    const now = Date.now();
    const windowStart = now - WINDOW_SECONDS * 1000;

    const totalKey = `${RATE_PREFIX}${ip}:total`;
    const invalidKey = `${RATE_PREFIX}${ip}:invalid`;

    // Atomic operations with pipeline
    const pipeline = redis.multi();

    // Remove old entries
    pipeline.zRemRangeByScore(totalKey, '-inf', windowStart);
    pipeline.zRemRangeByScore(invalidKey, '-inf', windowStart);

    // Add current share
    const shareId = `${now}:${Math.random().toString(36).substring(2, 8)}`;
    pipeline.zAdd(totalKey, { score: now, value: shareId });
    if (!isValid) {
      pipeline.zAdd(invalidKey, { score: now, value: shareId });
    }

    // Set TTL
    pipeline.expire(totalKey, WINDOW_SECONDS + 10);
    pipeline.expire(invalidKey, WINDOW_SECONDS + 10);

    // Get counts
    pipeline.zCard(totalKey);
    pipeline.zCard(invalidKey);

    const results = await pipeline.exec();

    // Results: [zrem, zrem, zadd, zadd?, expire, expire, zcard, zcard]
    const totalShares = (results?.[results.length - 2] as number) ?? 0;
    const invalidShares = (results?.[results.length - 1] as number) ?? 0;
    const invalidPercent = totalShares > 0 ? (invalidShares / totalShares) * 100 : 0;

    const allowed = totalShares <= maxShares && invalidPercent <= this.maxInvalidSharesPercent;

    return {
      allowed,
      totalShares,
      invalidShares,
      invalidPercent,
      limit: maxShares,
    };
  }

  private recordShareLocal(ip: string, isValid: boolean, maxShares: number): RateLimitResult {
    const now = Date.now();
    let entry = localRates.get(ip);

    // Reset window if expired
    if (!entry || now - entry.windowStart > WINDOW_SECONDS * 1000) {
      entry = { total: 0, invalid: 0, windowStart: now };
      localRates.set(ip, entry);
    }

    entry.total++;
    if (!isValid) {
      entry.invalid++;
    }

    const invalidPercent = entry.total > 0 ? (entry.invalid / entry.total) * 100 : 0;
    const allowed = entry.total <= maxShares && invalidPercent <= this.maxInvalidSharesPercent;

    return {
      allowed,
      totalShares: entry.total,
      invalidShares: entry.invalid,
      invalidPercent,
      limit: maxShares,
    };
  }

  /**
   * Get current stats for an IP
   */
  async getStats(ip: string): Promise<{ totalShares: number; invalidShares: number; invalidPercent: number }> {
    if (!isRedisInitialized()) {
      const entry = localRates.get(ip);
      if (!entry) {
        return { totalShares: 0, invalidShares: 0, invalidPercent: 0 };
      }
      const invalidPercent = entry.total > 0 ? (entry.invalid / entry.total) * 100 : 0;
      return { totalShares: entry.total, invalidShares: entry.invalid, invalidPercent };
    }

    try {
      const redis = getRedis();
      const now = Date.now();
      const windowStart = now - WINDOW_SECONDS * 1000;

      const totalShares = await redis.zCount(`${RATE_PREFIX}${ip}:total`, windowStart, '+inf');
      const invalidShares = await redis.zCount(`${RATE_PREFIX}${ip}:invalid`, windowStart, '+inf');
      const invalidPercent = totalShares > 0 ? (invalidShares / totalShares) * 100 : 0;

      return { totalShares, invalidShares, invalidPercent };
    } catch (error) {
      logger.warn(`Redis getStats failed: ${String(error)}`);
      return { totalShares: 0, invalidShares: 0, invalidPercent: 0 };
    }
  }

  /**
   * Cleanup local cache periodically
   */
  cleanupLocalCache(): void {
    const now = Date.now();
    for (const [ip, entry] of localRates.entries()) {
      if (now - entry.windowStart > WINDOW_SECONDS * 2000) {
        localRates.delete(ip);
      }
    }
  }
}
```

---

## Phase 4: Distributed Locking (~2h)

### 4.1 Проблема

`KaspaWalletAdapter.txMutex` локальный. При multi-instance возможны concurrent transactions.

### 4.2 Решение: Simple Redis Lock (SETNX)

Redlock избыточен для single Redis instance. Используем простой SETNX:

**Новый файл:** `src/redis/distributed-lock.ts`

```typescript
import { getRedis, isRedisInitialized } from './index';
import logger from '../utils/logger';
import { getInstanceId } from '../instance-identity';

const LOCK_PREFIX = 'lock:';

export interface LockOptions {
  ttlMs: number;
  retryCount?: number;
  retryDelayMs?: number;
}

const DEFAULT_OPTIONS: Required<LockOptions> = {
  ttlMs: 60000,
  retryCount: 10,
  retryDelayMs: 200,
};

/**
 * Acquire a distributed lock using Redis SETNX
 */
export async function acquireLock(
  resource: string,
  options: LockOptions = DEFAULT_OPTIONS
): Promise<string | null> {
  if (!isRedisInitialized()) {
    logger.debug(`Redis not available, lock ${resource} granted locally`);
    return 'local';
  }

  const opts = { ...DEFAULT_OPTIONS, ...options };
  const redis = getRedis();
  const key = LOCK_PREFIX + resource;
  const lockValue = `${getInstanceId()}:${Date.now()}:${Math.random().toString(36).substring(2)}`;

  for (let attempt = 0; attempt < opts.retryCount; attempt++) {
    try {
      // SET key value NX PX ttl
      const result = await redis.set(key, lockValue, {
        NX: true,
        PX: opts.ttlMs,
      });

      if (result === 'OK') {
        logger.debug(`Lock acquired: ${resource}`);
        return lockValue;
      }

      // Lock exists, wait and retry
      await sleep(opts.retryDelayMs + Math.random() * 50); // jitter
    } catch (error) {
      logger.warn(`Lock acquire error (attempt ${attempt + 1}): ${String(error)}`);
      await sleep(opts.retryDelayMs);
    }
  }

  logger.warn(`Failed to acquire lock ${resource} after ${opts.retryCount} attempts`);
  return null;
}

/**
 * Release a distributed lock
 */
export async function releaseLock(resource: string, lockValue: string): Promise<boolean> {
  if (lockValue === 'local' || !isRedisInitialized()) {
    return true;
  }

  const redis = getRedis();
  const key = LOCK_PREFIX + resource;

  try {
    // Only delete if we own the lock (Lua script for atomicity)
    const script = `
      if redis.call("get", KEYS[1]) == ARGV[1] then
        return redis.call("del", KEYS[1])
      else
        return 0
      end
    `;

    const result = await redis.eval(script, {
      keys: [key],
      arguments: [lockValue],
    });

    const released = result === 1;
    if (released) {
      logger.debug(`Lock released: ${resource}`);
    } else {
      logger.warn(`Lock release failed (not owner): ${resource}`);
    }
    return released;
  } catch (error) {
    logger.error(`Lock release error: ${String(error)}`);
    return false;
  }
}

/**
 * Execute function with distributed lock
 */
export async function withDistributedLock<T>(
  resource: string,
  options: LockOptions,
  fn: () => Promise<T>
): Promise<T> {
  const lockValue = await acquireLock(resource, options);

  if (!lockValue) {
    throw new Error(`Failed to acquire lock: ${resource}`);
  }

  try {
    return await fn();
  } finally {
    await releaseLock(resource, lockValue);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
```

### 4.3 Интеграция в Wallet

**Изменения в:** `src/wallet/infrastructure/kaspa-wallet.adapter.ts`

```typescript
import { withDistributedLock } from '../../redis/distributed-lock';
import { Mutex } from 'async-mutex';

export class KaspaWalletAdapter {
  // Local mutex for same-instance concurrency
  private readonly localTxMutex = new Mutex();

  async sendTransaction(outputs: TransactionOutput[]): Promise<TransactionResult> {
    // Distributed lock for multi-instance
    return withDistributedLock(
      'wallet:tx',
      { ttlMs: 60000, retryCount: 10, retryDelayMs: 500 },
      async () => {
        // Local mutex for same-instance
        return this.localTxMutex.runExclusive(async () => {
          // ... existing transaction logic
        });
      }
    );
  }
}
```

---

## Phase 5: Метрики и Feature Flags (~2h)

### 5.1 Feature Flags

**Изменения в:** `src/config/schema.ts`

```typescript
multiInstance: z.object({
  enabled: z.boolean().default(false),
  redisJobCache: z.boolean().default(true),
  redisBanList: z.boolean().default(true),
  redisRateLimiting: z.boolean().default(true),
  distributedLocking: z.boolean().default(true),
}).default({}),
```

### 5.2 Новые метрики

**Добавить в:** `src/monitoring/metrics.ts`

```typescript
// Multi-instance metrics
redisJobCacheHits: getOrCreateCounter('qaspa_pool_redis_job_cache_hits_total', 'Redis job cache hits'),
redisJobCacheMisses: getOrCreateCounter('qaspa_pool_redis_job_cache_misses_total', 'Redis job cache misses'),
redisJobCacheFallbacks: getOrCreateCounter('qaspa_pool_redis_job_cache_fallbacks_total', 'Redis job cache local fallbacks'),

redisBanChecks: getOrCreateCounter('qaspa_pool_redis_ban_checks_total', 'Redis ban list checks', ['source']), // redis/local
redisBanEvents: getOrCreateCounter('qaspa_pool_redis_ban_events_total', 'Total ban events'),

redisRateLimitChecks: getOrCreateCounter('qaspa_pool_redis_rate_limit_checks_total', 'Redis rate limit checks', ['result']), // allowed/denied
redisRateLimitByIP: getOrCreateGauge('qaspa_pool_redis_rate_limited_ips', 'Number of IPs currently rate limited'),

distributedLockAcquired: getOrCreateCounter('qaspa_pool_distributed_lock_acquired_total', 'Distributed locks acquired', ['resource']),
distributedLockFailed: getOrCreateCounter('qaspa_pool_distributed_lock_failed_total', 'Distributed lock failures', ['resource']),
distributedLockWaitTime: getOrCreateHistogram(
  'qaspa_pool_distributed_lock_wait_seconds',
  'Time waiting for distributed lock',
  [0.01, 0.05, 0.1, 0.5, 1, 5],
  ['resource']
),

// Instance metrics
instanceId: getOrCreateGauge('qaspa_pool_instance_info', 'Instance information', ['instance_id']),
```

---

## Checklist

### Phase 0: Instance Identity
- [ ] Создать `src/instance-identity.ts`
- [ ] Интегрировать в `src/index.ts`
- [ ] Обновить `StratumConnection` для использования generateConnectionId()
- [ ] Обновить generateExtranonce1() с instance prefix

### Phase 1: Redis Job Cache
- [ ] Создать `src/stratum/redis-job-cache.ts`
- [ ] Реализовать Pub/Sub для stale notifications
- [ ] Интегрировать в ShareValidator (async API)
- [ ] Unit tests для RedisJobCache
- [ ] Integration test: job across instances

### Phase 2: Redis Ban List
- [ ] Создать `src/stratum/redis-ban-list.ts`
- [ ] Интегрировать в ConnectionProtection
- [ ] Unit tests
- [ ] Integration test: ban persistence

### Phase 3: Redis Rate Limiting
- [ ] Создать `src/stratum/redis-rate-limiter.ts`
- [ ] Rate limiting по IP (не connectionId!)
- [ ] Local fallback
- [ ] Unit tests
- [ ] Load test

### Phase 4: Distributed Locking
- [ ] Создать `src/redis/distributed-lock.ts`
- [ ] Simple SETNX (не Redlock)
- [ ] Lua script для safe release
- [ ] Интегрировать в KaspaWalletAdapter
- [ ] Unit tests
- [ ] Concurrency test

### Phase 5: Feature Flags & Metrics
- [ ] Добавить config options
- [ ] Добавить метрики
- [ ] Dashboard updates

### Final
- [ ] TypeScript check
- [ ] Lint check
- [ ] All tests pass
- [ ] Multi-instance load test
- [ ] Documentation

---

## Deployment

### Docker Compose (Multi-Instance)

```yaml
version: '3.8'

services:
  pool-a:
    image: qaspa-pool:latest
    environment:
      - NODE_ENV=production
      - INSTANCE_ID=a
      - REDIS_URL=redis://redis:6379
      - DATABASE_URL=postgres://...
      - MULTI_INSTANCE_ENABLED=true
    depends_on:
      - redis
      - postgres

  pool-b:
    image: qaspa-pool:latest
    environment:
      - NODE_ENV=production
      - INSTANCE_ID=b
      - REDIS_URL=redis://redis:6379
      - DATABASE_URL=postgres://...
      - MULTI_INSTANCE_ENABLED=true
    depends_on:
      - redis
      - postgres

  nginx:
    image: nginx:alpine
    ports:
      - "3333:3333"
      - "3334:3334"
    volumes:
      - ./nginx-stratum.conf:/etc/nginx/nginx.conf:ro
    depends_on:
      - pool-a
      - pool-b

  redis:
    image: redis:7-alpine
    volumes:
      - redis_data:/data
    command: redis-server --appendonly yes

  postgres:
    image: postgres:15-alpine
    environment:
      - POSTGRES_DB=qaspa_pool
      - POSTGRES_USER=pool
      - POSTGRES_PASSWORD=secret
    volumes:
      - postgres_data:/var/lib/postgresql/data

volumes:
  redis_data:
  postgres_data:
```

### Nginx Stratum Load Balancing

```nginx
# nginx-stratum.conf
worker_processes auto;

events {
    worker_connections 10240;
}

stream {
    log_format stratum '$remote_addr [$time_local] '
                       '$protocol $status $bytes_sent $bytes_received '
                       '$session_time "$upstream_addr"';

    access_log /var/log/nginx/stratum.log stratum;

    upstream stratum_pool {
        # Round-robin (requires Redis shared state)
        server pool-a:3333 max_fails=3 fail_timeout=30s;
        server pool-b:3333 max_fails=3 fail_timeout=30s;

        # Alternative: sticky sessions (fallback без Redis)
        # hash $remote_addr consistent;
    }

    upstream stratum_vardiff {
        server pool-a:3334 max_fails=3 fail_timeout=30s;
        server pool-b:3334 max_fails=3 fail_timeout=30s;
    }

    server {
        listen 3333;
        proxy_pass stratum_pool;
        proxy_timeout 600s;
        proxy_connect_timeout 10s;
    }

    server {
        listen 3334;
        proxy_pass stratum_vardiff;
        proxy_timeout 600s;
        proxy_connect_timeout 10s;
    }
}
```

---

## Rollback Plan

### Быстрый откат

1. **Feature flag**: `MULTI_INSTANCE_ENABLED=false` отключает все Redis state
2. **Sticky sessions**: Изменить nginx на `hash $remote_addr consistent`
3. **Local fallback**: Все компоненты автоматически используют local cache при недоступности Redis

### Порядок отката

```bash
# 1. Переключить nginx на sticky sessions
sed -i 's/# hash/hash/' /etc/nginx/nginx.conf
nginx -s reload

# 2. Отключить multi-instance в config
# MULTI_INSTANCE_ENABLED=false

# 3. Перезапустить пул
docker-compose restart pool-a pool-b
```

---

## Оценка рисков

| Риск | Вероятность | Влияние | Митигация |
|------|-------------|---------|-----------|
| Redis недоступен | Средняя | Среднее | Local fallback во всех компонентах |
| Job не найден | Низкая | Высокое | Pub/Sub + local cache |
| Lock contention | Низкая | Среднее | Retry с jitter + timeout |
| Race conditions в payouts | Низкая | Высокое | Distributed lock + DB lock |
| Extranonce1 collision | Очень низкая | Высокое | Instance ID prefix |
| Увеличенная latency | Высокая | Низкое | Local caching везде |

---

## Тестирование

### Сценарии для integration tests

1. **Job Cache**: Miner подключается к A, submit на B → должен найти job
2. **Ban List**: Ban на A → reject на B через 1 секунду
3. **Rate Limiting**: Miner превышает лимит переключаясь A↔B → всё равно заблокирован
4. **Distributed Lock**: Concurrent payouts с двух instances → только один выполняется
5. **Failover**: Redis падает → graceful degradation на local cache
6. **Stale Notification**: Block found на A → jobs stale на B через Pub/Sub

---

## Приоритеты реализации

1. **Phase 0 (Instance Identity)** — БАЗОВЫЙ, нужен для всего остального
2. **Phase 1 (Job Cache + Pub/Sub)** — КРИТИЧНО для multi-instance
3. **Phase 4 (Distributed Lock)** — КРИТИЧНО для payouts
4. **Phase 2 (Ban List)** — ВЫСОКИЙ приоритет
5. **Phase 3 (Rate Limiting по IP)** — СРЕДНИЙ приоритет
6. **Phase 5 (Metrics + Flags)** — СРЕДНИЙ приоритет
