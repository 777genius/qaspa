/**
 * Devnet E2E Test Configuration
 *
 * Configuration for running E2E tests against real devnet infrastructure.
 * Uses testnet/compose/docker-compose.devnet.yml
 */

export interface DevnetConfig {
  database: {
    url: string;
    testSchema: string;
  };
  redis: {
    url: string;
    testPrefix: string;
  };
  kaspad: {
    seed: {
      grpc: string;
      wrpc: string;
    };
    peer1: {
      grpc: string;
    };
  };
  pool: {
    stratum: {
      host: string;
      port: number;
    };
    metricsUrl: string;
    healthUrl: string;
    address: string;
  };
  test: {
    confirmationsRequired: number;
    blockConfirmationIntervalMs: number;
    payoutIntervalMs: number;
    minPayoutAmount: string;
    blockWaitTimeoutMs: number;
    confirmationWaitTimeoutMs: number;
    defaultTestTimeout: number;
  };
}

export const DEVNET_CONFIG: DevnetConfig = {
  // Database (pool-db on port 5435)
  database: {
    url: process.env.E2E_DATABASE_URL ?? 'postgres://qaspa_pool:pool_secret@localhost:5435/qaspa_pool',
    testSchema: 'public',
  },

  // Redis
  redis: {
    url: process.env.E2E_REDIS_URL ?? 'redis://localhost:6379',
    testPrefix: 'e2e:',
  },

  // Kaspad nodes
  kaspad: {
    seed: {
      grpc: process.env.E2E_KASPAD_GRPC ?? 'grpc://localhost:16210',
      wrpc: process.env.E2E_KASPAD_WRPC ?? 'ws://localhost:17210',
    },
    peer1: {
      grpc: 'grpc://localhost:16310',
    },
  },

  // Pool
  pool: {
    stratum: {
      host: process.env.E2E_STRATUM_HOST ?? 'localhost',
      port: parseInt(process.env.E2E_STRATUM_PORT ?? '3333', 10),
    },
    metricsUrl: process.env.E2E_POOL_METRICS ?? 'http://localhost:9300',
    healthUrl: process.env.E2E_POOL_HEALTH ?? 'http://localhost:9300/health',
    address: 'kaspadev:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq6cqmuuq4',
  },

  // Test parameters (accelerated for tests)
  test: {
    // Reduced intervals for faster tests
    confirmationsRequired: 10, // instead of 100
    blockConfirmationIntervalMs: 5000, // instead of 30s
    payoutIntervalMs: 5000, // instead of 1h
    minPayoutAmount: '10000000', // 0.1 QAS (instead of 1 QAS)

    // Timeouts for waiting
    blockWaitTimeoutMs: 120000, // 2 min to wait for block
    confirmationWaitTimeoutMs: 180000, // 3 min to wait for confirmation
    defaultTestTimeout: 300000, // 5 min default test timeout
  },
};

/**
 * Test miner addresses for E2E tests
 */
export const TEST_MINERS = {
  miner1: {
    address: 'kaspadev:qztest1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpw4f86',
    workerName: 'e2e-worker-1',
  },
  miner2: {
    address: 'kaspadev:qztest2qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpw4f87',
    workerName: 'e2e-worker-2',
  },
  miner3: {
    address: 'kaspadev:qztest3qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpw4f88',
    workerName: 'e2e-worker-3',
  },
};

/**
 * Check if pool is running and healthy
 */
export async function isPoolHealthy(): Promise<boolean> {
  try {
    const response = await fetch(DEVNET_CONFIG.pool.healthUrl, {
      signal: AbortSignal.timeout(2000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * Check if pool is fully healthy (node synced, templates fresh)
 * Returns true only when status is "ok", not "degraded" or "warning"
 */
export async function isPoolFullyHealthy(): Promise<boolean> {
  try {
    const response = await fetch(DEVNET_CONFIG.pool.healthUrl, {
      signal: AbortSignal.timeout(2000),
    });
    if (!response.ok) return false;
    const data = (await response.json()) as { status: string };
    return data.status === 'ok';
  } catch {
    return false;
  }
}

/**
 * Check if database is accessible
 */
export async function isDatabaseAccessible(): Promise<boolean> {
  try {
    const { Pool } = await import('pg');
    const pool = new Pool({ connectionString: DEVNET_CONFIG.database.url });
    const result = await pool.query('SELECT 1');
    await pool.end();
    return result.rowCount === 1;
  } catch {
    return false;
  }
}

/**
 * Ensure devnet infrastructure is running
 */
export async function ensureDevnetRunning(): Promise<void> {
  const poolHealthy = await isPoolHealthy();
  const dbAccessible = await isDatabaseAccessible();

  if (!poolHealthy) {
    throw new Error(
      'Pool is not running or not healthy.\n' +
        'Start devnet with: cd testnet && make up-pool\n' +
        'Or for full stack: cd testnet && make up-full'
    );
  }

  if (!dbAccessible) {
    throw new Error(
      'Database is not accessible.\n' +
        `Connection URL: ${DEVNET_CONFIG.database.url}\n` +
        'Ensure pool-db container is running.'
    );
  }
}
