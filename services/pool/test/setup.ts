/**
 * Vitest Test Setup
 *
 * Global setup for all tests.
 */

import { beforeAll, afterAll } from 'vitest';

// Set DATABASE_URL for Prisma if not already set
// Use E2E_DATABASE_URL or default devnet connection
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL =
    process.env.E2E_DATABASE_URL ??
    'postgres://qaspa_pool:pool_secret@localhost:5435/qaspa_pool';
}

// E2E test configuration
export const E2E_CONFIG = {
  // Pool endpoints (assumes pool is running locally)
  healthUrl: process.env.POOL_HEALTH_URL ?? 'http://localhost:9300/health',
  readyUrl: process.env.POOL_READY_URL ?? 'http://localhost:9300/ready',
  liveUrl: process.env.POOL_LIVE_URL ?? 'http://localhost:9300/live',
  metricsUrl: process.env.POOL_METRICS_URL ?? 'http://localhost:9300/metrics',

  // Stratum server
  stratumHost: process.env.STRATUM_HOST ?? 'localhost',
  stratumPort: parseInt(process.env.STRATUM_PORT ?? '3333', 10),

  // Test miner credentials
  testWorkerName: 'test-worker',
  testAddress: 'kaspadev:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq6cqmuuq4',
  testPassword: 'x',

  // Timeouts
  requestTimeout: 5000,
  stratumTimeout: 10000,
};

// Check if pool is running
export async function isPoolRunning(): Promise<boolean> {
  try {
    const response = await fetch(E2E_CONFIG.liveUrl, {
      signal: AbortSignal.timeout(2000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

// Mock Redis connection for unit tests that don't need it
beforeAll(() => {
  // Unit tests don't need real Redis
  if (!process.env.REDIS_URL) {
    process.env.REDIS_URL = '';
  }
});

afterAll(() => {
  // Cleanup
});
