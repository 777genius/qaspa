import { config as dotenvConfig } from 'dotenv';
import { configSchema, type Config } from './schema';
import logger from '../utils/logger';

// Load .env file
dotenvConfig();

export function loadConfig(): Config {
  const rawConfig = {
    nodeEnv: process.env.NODE_ENV,
    logLevel: process.env.LOG_LEVEL,

    network: {
      id: process.env.QASPA_NETWORK,
      grpcUrl: process.env.QASPA_GRPC_URL,
      wrpcUrl: process.env.QASPA_WRPC_URL,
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

    pool: {
      address: process.env.POOL_ADDRESS,
      extraData: process.env.POOL_EXTRA_DATA,
      // Legacy feePercent - use rewards.poolFeePercent for new code
      feePercent: process.env.POOL_FEE_PERCENT
        ? parseFloat(process.env.POOL_FEE_PERCENT)
        : undefined,
      stealthPayoutsEnabled: process.env.STEALTH_PAYOUTS_ENABLED === 'true',
      minPayout: process.env.POOL_MIN_PAYOUT,
      payoutIntervalMs: process.env.POOL_PAYOUT_INTERVAL_MS
        ? parseInt(process.env.POOL_PAYOUT_INTERVAL_MS, 10)
        : undefined,
      maxPayoutsPerTx: process.env.POOL_MAX_PAYOUTS_PER_TX
        ? parseInt(process.env.POOL_MAX_PAYOUTS_PER_TX, 10)
        : undefined,
    },

    stratum: {
      port: process.env.STRATUM_PORT ? parseInt(process.env.STRATUM_PORT, 10) : undefined,
      vardiffPort: process.env.STRATUM_VARDIFF_PORT
        ? parseInt(process.env.STRATUM_VARDIFF_PORT, 10)
        : undefined,
      maxConnections: process.env.STRATUM_MAX_CONNECTIONS
        ? parseInt(process.env.STRATUM_MAX_CONNECTIONS, 10)
        : undefined,
      initialDifficulty: process.env.STRATUM_INITIAL_DIFFICULTY
        ? parseInt(process.env.STRATUM_INITIAL_DIFFICULTY, 10)
        : undefined,
      sharesPerMinute: process.env.STRATUM_SHARES_PER_MINUTE
        ? parseInt(process.env.STRATUM_SHARES_PER_MINUTE, 10)
        : undefined,
      maxSharesPerSecond: process.env.STRATUM_MAX_SHARES_PER_SECOND
        ? parseInt(process.env.STRATUM_MAX_SHARES_PER_SECOND, 10)
        : undefined,
      maxInvalidSharesPercent: process.env.STRATUM_MAX_INVALID_SHARES_PERCENT
        ? parseInt(process.env.STRATUM_MAX_INVALID_SHARES_PERCENT, 10)
        : undefined,
      banDurationMs: process.env.STRATUM_BAN_DURATION_MS
        ? parseInt(process.env.STRATUM_BAN_DURATION_MS, 10)
        : undefined,
    },

    monitoring: {
      port: process.env.MONITORING_PORT ? parseInt(process.env.MONITORING_PORT, 10) : undefined,
    },

    // Reward strategy configuration
    rewards: {
      strategy: process.env.REWARD_STRATEGY,
      poolFeePercent: process.env.POOL_FEE_PERCENT
        ? parseFloat(process.env.POOL_FEE_PERCENT)
        : undefined,
      pplnsWindowSize: process.env.PPLNS_WINDOW_SIZE
        ? parseInt(process.env.PPLNS_WINDOW_SIZE, 10)
        : undefined,
      minSharesForPplns: process.env.MIN_SHARES_FOR_PPLNS
        ? parseInt(process.env.MIN_SHARES_FOR_PPLNS, 10)
        : undefined,
      ppsShareValue: process.env.PPS_SHARE_VALUE,
    },

    // Wallet configuration
    wallet: {
      privateKey: process.env.WALLET_PRIVATE_KEY,
      privateKeyFile: process.env.WALLET_PRIVATE_KEY_FILE,
      keyPassword: process.env.WALLET_KEY_PASSWORD,
      minPoolBalance: process.env.WALLET_MIN_POOL_BALANCE,
      maxOutputsPerTx: process.env.WALLET_MAX_OUTPUTS_PER_TX
        ? parseInt(process.env.WALLET_MAX_OUTPUTS_PER_TX, 10)
        : undefined,
      maxRetries: process.env.WALLET_MAX_RETRIES
        ? parseInt(process.env.WALLET_MAX_RETRIES, 10)
        : undefined,
      retryDelayMs: process.env.WALLET_RETRY_DELAY_MS
        ? parseInt(process.env.WALLET_RETRY_DELAY_MS, 10)
        : undefined,
    },

    // Payout configuration
    payout: {
      minPayoutAmount: process.env.PAYOUT_MIN_AMOUNT,
      payoutIntervalMs: process.env.PAYOUT_INTERVAL_MS
        ? parseInt(process.env.PAYOUT_INTERVAL_MS, 10)
        : undefined,
      confirmationIntervalMs: process.env.PAYOUT_CONFIRMATION_INTERVAL_MS
        ? parseInt(process.env.PAYOUT_CONFIRMATION_INTERVAL_MS, 10)
        : undefined,
      maxRetries: process.env.PAYOUT_MAX_RETRIES
        ? parseInt(process.env.PAYOUT_MAX_RETRIES, 10)
        : undefined,
    },

    // Blocks confirmation configuration
    blocks: {
      confirmationsRequired: process.env.BLOCKS_CONFIRMATIONS_REQUIRED
        ? parseInt(process.env.BLOCKS_CONFIRMATIONS_REQUIRED, 10)
        : undefined,
      pollIntervalMs: process.env.BLOCKS_POLL_INTERVAL_MS
        ? parseInt(process.env.BLOCKS_POLL_INTERVAL_MS, 10)
        : undefined,
    },

    // Multi-instance configuration
    multiInstance: {
      enabled: process.env.MULTI_INSTANCE_ENABLED === 'true',
      instanceId: process.env.INSTANCE_ID,
      jobCacheTtlSeconds: process.env.JOB_CACHE_TTL_SECONDS
        ? parseInt(process.env.JOB_CACHE_TTL_SECONDS, 10)
        : undefined,
      lockTtlMs: process.env.LOCK_TTL_MS
        ? parseInt(process.env.LOCK_TTL_MS, 10)
        : undefined,
      lockRetryCount: process.env.LOCK_RETRY_COUNT
        ? parseInt(process.env.LOCK_RETRY_COUNT, 10)
        : undefined,
      lockRetryDelayMs: process.env.LOCK_RETRY_DELAY_MS
        ? parseInt(process.env.LOCK_RETRY_DELAY_MS, 10)
        : undefined,
      rateLimitWindowSeconds: process.env.RATE_LIMIT_WINDOW_SECONDS
        ? parseInt(process.env.RATE_LIMIT_WINDOW_SECONDS, 10)
        : undefined,
      pubSubEnabled: process.env.PUBSUB_ENABLED !== 'false', // default true
    },
  };

  const result = configSchema.safeParse(rawConfig);

  if (!result.success) {
    logger.error(`Invalid configuration: ${result.error.message}`);
    throw new Error(`Configuration validation failed: ${result.error.message}`);
  }

  return result.data;
}

export type { Config } from './schema';
