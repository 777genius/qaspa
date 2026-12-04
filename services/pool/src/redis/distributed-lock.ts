/**
 * Distributed Lock
 *
 * Simple Redis-based distributed locking for multi-instance deployments.
 * Uses SETNX with TTL for lock acquisition and Lua script for safe release.
 *
 * Features:
 * - Lock acquisition with retry and jitter
 * - Safe release (only owner can release)
 * - TTL-based automatic expiration
 * - Local fallback when Redis unavailable
 */

import { randomBytes } from 'crypto';
import { getRedis, isRedisInitialized } from './index';
import { getInstanceId } from '../instance-identity';
import logger from '../utils/logger';

// =============================================================================
// TYPES
// =============================================================================

export interface LockOptions {
  ttlMs: number;
  retryCount?: number;
  retryDelayMs?: number;
}

// =============================================================================
// CONSTANTS
// =============================================================================

const LOCK_PREFIX = 'lock:';

const DEFAULT_OPTIONS: Required<LockOptions> = {
  ttlMs: 60000,
  retryCount: 10,
  retryDelayMs: 200,
};

// Lua script for safe lock release (only owner can release)
// Uses Redis EVAL command (server-side Lua, not JS eval)
const RELEASE_LOCK_SCRIPT = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
else
  return 0
end
`;

// =============================================================================
// HELPERS
// =============================================================================

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function generateLockValue(): string {
  const timestamp = Date.now();
  const random = randomBytes(4).toString('hex'); // 8 hex chars, cryptographically secure
  return `${getInstanceId()}:${String(timestamp)}:${random}`;
}

// =============================================================================
// LOCK FUNCTIONS
// =============================================================================

/**
 * Acquire a distributed lock using Redis SETNX
 * Returns lock value on success, null on failure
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
  const lockValue = generateLockValue();

  for (let attempt = 0; attempt < opts.retryCount; attempt++) {
    try {
      // SET key value NX PX ttl
      const result = await redis.set(key, lockValue, {
        NX: true,
        PX: opts.ttlMs,
      });

      if (result === 'OK') {
        logger.debug(`Lock acquired: ${resource} (attempt ${String(attempt + 1)})`);
        return lockValue;
      }

      // Lock exists, wait and retry with jitter
      const jitter = Math.random() * 50;
      await sleep(opts.retryDelayMs + jitter);
    } catch (error) {
      logger.warn(`Lock acquire error (attempt ${String(attempt + 1)}): ${String(error)}`);
      await sleep(opts.retryDelayMs);
    }
  }

  logger.warn(`Failed to acquire lock ${resource} after ${String(opts.retryCount)} attempts`);
  return null;
}

/**
 * Release a distributed lock
 * Only releases if we own the lock (using Lua script for atomicity)
 */
export async function releaseLock(
  resource: string,
  lockValue: string
): Promise<boolean> {
  // Local lock - always succeeds
  if (lockValue === 'local' || !isRedisInitialized()) {
    return true;
  }

  const redis = getRedis();
  const key = LOCK_PREFIX + resource;

  try {
    // Use sendCommand to run Redis EVAL (Lua script on server)
    // This is safe - it's server-side Lua execution, not JS eval
    const result = await redis.sendCommand([
      'EVAL',
      RELEASE_LOCK_SCRIPT,
      '1', // number of keys
      key,
      lockValue,
    ]);

    const released = result === 1;
    if (released) {
      logger.debug(`Lock released: ${resource}`);
    } else {
      logger.warn(`Lock release failed (not owner or expired): ${resource}`);
    }
    return released;
  } catch (error) {
    logger.error(`Lock release error: ${String(error)}`);
    return false;
  }
}

/**
 * Check if a lock is currently held
 */
export async function isLocked(resource: string): Promise<boolean> {
  if (!isRedisInitialized()) {
    return false;
  }

  try {
    const redis = getRedis();
    const key = LOCK_PREFIX + resource;
    const value = await redis.get(key);
    return value !== null;
  } catch (error) {
    logger.warn(`isLocked check failed: ${String(error)}`);
    return false;
  }
}

/**
 * Get lock info (for debugging)
 */
export async function getLockInfo(
  resource: string
): Promise<{ held: boolean; holder?: string; ttl?: number } | null> {
  if (!isRedisInitialized()) {
    return null;
  }

  try {
    const redis = getRedis();
    const key = LOCK_PREFIX + resource;

    const [value, ttl] = await Promise.all([redis.get(key), redis.pTTL(key)]);

    if (value === null) {
      return { held: false };
    }

    return {
      held: true,
      holder: value,
      ttl: ttl > 0 ? ttl : undefined,
    };
  } catch (error) {
    logger.warn(`getLockInfo failed: ${String(error)}`);
    return null;
  }
}

// =============================================================================
// WITH LOCK HELPER
// =============================================================================

/**
 * Run function with distributed lock
 * Acquires lock, runs function, releases lock
 */
export async function withDistributedLock<T>(
  resource: string,
  options: LockOptions,
  fn: () => Promise<T>
): Promise<T> {
  const lockValue = await acquireLock(resource, options);

  if (!lockValue) {
    throw new Error(`Failed to acquire distributed lock: ${resource}`);
  }

  try {
    return await fn();
  } finally {
    await releaseLock(resource, lockValue);
  }
}

/**
 * Try to run function with lock, return null if lock not acquired
 * Does not throw on lock failure
 */
export async function tryWithDistributedLock<T>(
  resource: string,
  options: LockOptions,
  fn: () => Promise<T>
): Promise<T | null> {
  const lockValue = await acquireLock(resource, {
    ...options,
    retryCount: 1, // Only try once
  });

  if (!lockValue) {
    logger.debug(`Could not acquire lock ${resource}, skipping operation`);
    return null;
  }

  try {
    return await fn();
  } finally {
    await releaseLock(resource, lockValue);
  }
}
