/**
 * Redis client module
 *
 * Provides Redis connection for caching and pub/sub
 */

import { createClient, type RedisClientType } from 'redis';
import type { Config } from '../config/schema';
import logger from '../utils/logger';

let redisClient: RedisClientType | null = null;

/**
 * Initialize Redis connection
 */
export async function initRedis(config: Config): Promise<void> {
  if (redisClient) {
    logger.warn('Redis already initialized');
    return;
  }

  logger.info(`Connecting to Redis at ${config.redis.url}`);

  redisClient = createClient({
    url: config.redis.url,
    socket: {
      connectTimeout: 10000,
      reconnectStrategy: (retries: number): number | Error => {
        if (retries > 10) {
          logger.error(`Redis max reconnection attempts (${String(retries)}) reached`);
          return new Error('Redis max reconnection attempts reached');
        }
        const delay = Math.min(retries * 1000, 30000);
        logger.info(`Redis reconnecting in ${String(delay)}ms (attempt ${String(retries + 1)})`);
        return delay;
      },
    },
  });

  redisClient.on('error', (error: Error) => {
    logger.error(`Redis error: ${error.message}`);
  });

  redisClient.on('reconnecting', () => {
    logger.info('Redis reconnecting...');
  });

  await redisClient.connect();
  logger.info('Redis connected');
}

/**
 * Get Redis client
 * @throws Error if Redis not initialized
 */
export function getRedis(): RedisClientType {
  if (!redisClient) {
    throw new Error('Redis not initialized. Call initRedis() first.');
  }
  return redisClient;
}

/**
 * Check if Redis is initialized
 */
export function isRedisInitialized(): boolean {
  return redisClient !== null && redisClient.isReady;
}

/**
 * Close Redis connection
 */
export async function closeRedis(): Promise<void> {
  if (redisClient) {
    logger.info('Closing Redis connection...');
    await redisClient.quit();
    redisClient = null;
    logger.info('Redis connection closed');
  }
}

// Re-export distributed lock for convenience
export {
  acquireLock,
  releaseLock,
  isLocked,
  getLockInfo,
  withDistributedLock,
  tryWithDistributedLock,
  type LockOptions,
} from './distributed-lock';
