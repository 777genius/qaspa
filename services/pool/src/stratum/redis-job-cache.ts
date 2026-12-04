/**
 * Redis Job Cache
 *
 * Shared job cache for multi-instance pool deployments.
 * Uses Redis for storage and Pub/Sub for stale notifications.
 *
 * Features:
 * - Cross-instance job lookup (miner on instance A, submit on instance B)
 * - Pub/Sub for instant stale notifications across all instances
 * - Local cache fallback for Redis failures
 * - TTL-based automatic cleanup
 */

import { type RedisClientType } from 'redis';
import { getRedis, isRedisInitialized } from '../redis';
import { getInstanceId } from '../instance-identity';
import logger from '../utils/logger';
import { poolMetrics } from '../monitoring/metrics';

// =============================================================================
// TYPES
// =============================================================================

export interface JobInfo {
  prePoWHash: string;
  bits: number;
  timestamp: bigint;
  isStale: boolean;
  instanceId: string;
}

// =============================================================================
// CONSTANTS
// =============================================================================

const JOB_PREFIX = 'job:';
const JOB_TTL_SECONDS = 300; // 5 minutes
const STALE_CHANNEL = 'pool:jobs:stale';
const MAX_LOCAL_CACHE = 100;

// =============================================================================
// LOCAL CACHE (fallback)
// =============================================================================

const localCache = new Map<string, JobInfo>();

function cleanupLocalCache(): void {
  if (localCache.size > MAX_LOCAL_CACHE) {
    const keysToDelete = Array.from(localCache.keys()).slice(0, localCache.size - MAX_LOCAL_CACHE);
    for (const key of keysToDelete) {
      localCache.delete(key);
    }
  }
}

// =============================================================================
// REDIS JOB CACHE
// =============================================================================

export class RedisJobCache {
  private subscriber: RedisClientType | null = null;
  private onStaleCallback: ((jobId: string | null) => void) | null = null;
  private isSubscribed = false;

  /**
   * Initialize Pub/Sub subscriber for stale notifications
   */
  async initSubscriber(onStale: (jobId: string | null) => void): Promise<void> {
    if (!isRedisInitialized()) {
      logger.warn('Redis not initialized, Pub/Sub disabled');
      return;
    }

    if (this.isSubscribed) {
      logger.debug('Pub/Sub already subscribed');
      return;
    }

    this.onStaleCallback = onStale;

    try {
      // Create separate connection for subscriber (Redis requirement)
      const redis = getRedis();
      this.subscriber = redis.duplicate() as RedisClientType;
      await this.subscriber.connect();

      await this.subscriber.subscribe(STALE_CHANNEL, (message: string) => {
        if (this.onStaleCallback) {
          // message = 'all' for all jobs, or specific jobId
          const jobId = message === 'all' ? null : message;
          this.handleStaleNotification(jobId);
          this.onStaleCallback(jobId);
        }
      });

      this.isSubscribed = true;
      logger.info('Redis job cache Pub/Sub subscriber initialized');
    } catch (error) {
      logger.error(`Failed to initialize Pub/Sub subscriber: ${String(error)}`);
    }
  }

  /**
   * Store job in Redis
   */
  async setJob(jobId: string, info: JobInfo): Promise<void> {
    // Always store locally as fallback
    localCache.set(jobId, { ...info });
    cleanupLocalCache();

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
          const job: JobInfo = {
            prePoWHash: data.prePoWHash,
            bits: parseInt(data.bits, 10),
            timestamp: BigInt(data.timestamp),
            isStale: data.isStale === '1',
            instanceId: data.instanceId,
          };

          // Update local cache
          localCache.set(jobId, job);
          poolMetrics.redisJobCacheHits.inc();

          return job;
        }
        poolMetrics.redisJobCacheMisses.inc();
      } catch (error) {
        logger.warn(`Redis getJob failed, trying local cache: ${String(error)}`);
        poolMetrics.redisJobCacheFallbacks.inc();
      }
    }

    // Fallback to local cache
    const localJob = localCache.get(jobId);
    if (localJob) {
      poolMetrics.redisJobCacheHits.inc();
    } else {
      poolMetrics.redisJobCacheMisses.inc();
    }
    return localJob ?? null;
  }

  /**
   * Mark single job as stale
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
   * Retries on failure to ensure cross-instance consistency
   */
  async markAllStale(): Promise<void> {
    // Mark all local jobs stale immediately
    for (const job of localCache.values()) {
      job.isStale = true;
    }

    if (!isRedisInitialized()) return;

    // Retry Pub/Sub publish for cross-instance consistency
    const maxRetries = 3;
    let lastError: unknown;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        const redis = getRedis();
        await redis.publish(STALE_CHANNEL, 'all');
        poolMetrics.redisPubSubMessages.inc({ channel: 'stale' });
        logger.debug('Published stale notification to all instances');
        return;
      } catch (error) {
        lastError = error;
        if (attempt < maxRetries) {
          // Exponential backoff: 10ms, 20ms, 40ms
          const delay = 10 * Math.pow(2, attempt - 1);
          await new Promise((resolve) => setTimeout(resolve, delay));
        }
      }
    }

    // Log error but don't throw - local jobs are already marked stale
    // Other instances will eventually get new jobs from templates
    logger.error(`Redis markAllStale publish failed after ${maxRetries} retries: ${String(lastError)}`);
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
      logger.debug('Marked all local jobs as stale (Pub/Sub notification)');
    } else {
      const job = localCache.get(jobId);
      if (job) {
        job.isStale = true;
      }
    }
  }

  /**
   * Get cache statistics
   */
  getStats(): { localCacheSize: number; isSubscribed: boolean } {
    // Update metrics
    poolMetrics.redisJobCacheSize.set(localCache.size);

    return {
      localCacheSize: localCache.size,
      isSubscribed: this.isSubscribed,
    };
  }

  /**
   * Cleanup subscriber on shutdown
   */
  async shutdown(): Promise<void> {
    if (this.subscriber) {
      try {
        await this.subscriber.unsubscribe(STALE_CHANNEL);
        await this.subscriber.quit();
      } catch (error) {
        logger.warn(`Error during Pub/Sub shutdown: ${String(error)}`);
      }
      this.subscriber = null;
      this.isSubscribed = false;
      logger.info('Redis job cache Pub/Sub subscriber shut down');
    }
  }
}

// =============================================================================
// SINGLETON
// =============================================================================

export const redisJobCache = new RedisJobCache();

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

/**
 * Create job info with current instance ID
 */
export function createJobInfo(
  prePoWHash: string,
  bits: number,
  timestamp: bigint
): JobInfo {
  return {
    prePoWHash,
    bits,
    timestamp,
    isStale: false,
    instanceId: getInstanceId(),
  };
}
