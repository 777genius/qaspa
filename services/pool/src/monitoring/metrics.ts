/**
 * Prometheus Metrics Module
 *
 * Provides Prometheus-compatible metrics for monitoring.
 */

import promClient, { type Registry, type Counter, type Gauge, type Histogram } from 'prom-client';
import type { Request, Response } from 'express';
import type { TemplateManager } from '../pool/templates';

// Enable default metrics (CPU, memory, etc.)
// Guard against multiple registrations in test environments
try {
  promClient.collectDefaultMetrics({ prefix: 'qaspa_pool_' });
} catch {
  // Already registered - ignore in test environments
}

/**
 * Helper to get or create a metric (idempotent)
 */
function getOrCreateGauge(name: string, help: string): Gauge {
  const existing = promClient.register.getSingleMetric(name);
  if (existing) return existing as Gauge;
  return new promClient.Gauge({ name, help });
}

function getOrCreateCounter(name: string, help: string, labelNames?: readonly string[]): Counter {
  const existing = promClient.register.getSingleMetric(name);
  if (existing) return existing as Counter;
  const options: { name: string; help: string; labelNames?: string[] } = { name, help };
  if (labelNames && labelNames.length > 0) {
    options.labelNames = labelNames as string[];
  }
  return new promClient.Counter(options);
}

function getOrCreateHistogram(name: string, help: string, buckets: number[], labelNames?: readonly string[]): Histogram {
  const existing = promClient.register.getSingleMetric(name);
  if (existing) return existing as Histogram;
  const options: { name: string; help: string; buckets: number[]; labelNames?: string[] } = { name, help, buckets };
  if (labelNames && labelNames.length > 0) {
    options.labelNames = labelNames as string[];
  }
  return new promClient.Histogram(options);
}

/**
 * Pool metrics (idempotent - safe for multiple imports in tests)
 */
export const poolMetrics = {
  // Stratum connections
  connectedMiners: getOrCreateGauge('qaspa_pool_connected_miners', 'Number of currently connected miners'),

  // Shares
  sharesTotal: getOrCreateCounter('qaspa_pool_shares_total', 'Total number of shares submitted', ['status']),

  // Blocks
  blocksFound: getOrCreateCounter('qaspa_pool_blocks_found_total', 'Total number of blocks found'),
  blockRejections: getOrCreateCounter('qaspa_pool_block_rejections_total', 'Total number of block rejections'),
  blocksOrphaned: getOrCreateCounter('qaspa_pool_blocks_orphaned_total', 'Total number of orphaned blocks'),
  blocksRejected: getOrCreateCounter('qaspa_pool_blocks_rejected_total', 'Total number of rejected blocks'),

  // Hashrate
  poolHashrate: getOrCreateGauge('qaspa_pool_hashrate', 'Current pool hashrate'),

  // Templates
  templateAge: getOrCreateGauge('qaspa_pool_template_age_seconds', 'Age of current block template in seconds'),
  templateTransactions: getOrCreateGauge('qaspa_pool_template_transactions', 'Number of transactions in current template'),
  templateDaaScore: getOrCreateGauge('qaspa_pool_template_daa_score', 'DAA score of current block template'),

  // RPC latency
  rpcLatency: getOrCreateHistogram('qaspa_pool_rpc_latency_seconds', 'RPC call latency in seconds', [0.01, 0.05, 0.1, 0.5, 1, 2, 5], ['method']),

  // Node sync status
  nodeSynced: getOrCreateGauge('qaspa_pool_node_synced', 'Whether the node is synced (1) or not (0)'),

  // Connection status
  nodeConnected: getOrCreateGauge('qaspa_pool_node_connected', 'Whether connected to node (1) or not (0)'),

  // DAA score from node
  virtualDaaScore: getOrCreateGauge('qaspa_pool_virtual_daa_score', 'Current virtual DAA score from node'),

  // ==========================================================================
  // REWARD METRICS
  // ==========================================================================

  rewardDistributionsTotal: getOrCreateCounter('qaspa_pool_reward_distributions_total', 'Total number of reward distributions', ['strategy']),
  rewardDistributionErrors: getOrCreateCounter('qaspa_pool_reward_distribution_errors_total', 'Total number of reward distribution errors', ['error_type']),
  rewardDistributionTime: getOrCreateHistogram('qaspa_pool_reward_distribution_seconds', 'Time taken to distribute rewards', [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10], ['strategy']),
  totalRewardsDistributed: getOrCreateCounter('qaspa_pool_rewards_distributed_sompi_total', 'Total rewards distributed to miners (in sompi)'),
  poolFeeCollected: getOrCreateCounter('qaspa_pool_fee_collected_sompi_total', 'Total pool fees collected (in sompi)'),
  minersRewardedHistogram: getOrCreateHistogram('qaspa_pool_miners_rewarded', 'Number of miners rewarded per distribution', [1, 5, 10, 25, 50, 100, 250, 500, 1000]),
  shareWindowSize: getOrCreateGauge('qaspa_pool_share_window_size', 'Current PPLNS share window size'),

  // ==========================================================================
  // WALLET METRICS
  // ==========================================================================

  walletBalance: getOrCreateGauge('qaspa_pool_wallet_balance_sompi', 'Pool wallet balance in sompi'),
  walletSpendableUtxos: getOrCreateGauge('qaspa_pool_wallet_spendable_utxos', 'Number of spendable UTXOs in wallet'),
  walletTransactionsTotal: getOrCreateCounter('qaspa_pool_wallet_transactions_total', 'Total number of transactions sent', ['status']),

  // ==========================================================================
  // PAYOUT METRICS
  // ==========================================================================

  pendingPayouts: getOrCreateGauge('qaspa_pool_pending_payouts', 'Number of pending payouts'),
  payoutsProcessed: getOrCreateCounter('qaspa_pool_payouts_processed_total', 'Total payouts processed', ['status']),
  payoutAmountTotal: getOrCreateCounter('qaspa_pool_payout_amount_sompi_total', 'Total amount paid out (in sompi)'),

  // ==========================================================================
  // DATABASE METRICS
  // ==========================================================================

  dbQueryDuration: getOrCreateHistogram(
    'qaspa_pool_db_query_duration_seconds',
    'Database query duration',
    [0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1, 5],
    ['operation']
  ),
  dbQueryTotal: getOrCreateCounter('qaspa_pool_db_queries_total', 'Total database queries', ['operation', 'status']),
  dbConnectionPoolSize: getOrCreateGauge('qaspa_pool_db_connection_pool_size', 'Database connection pool size'),
  dbConnectionPoolWaiting: getOrCreateGauge('qaspa_pool_db_connection_pool_waiting', 'Database connections waiting'),

  // ==========================================================================
  // REDIS METRICS
  // ==========================================================================

  redisOpsTotal: getOrCreateCounter('qaspa_pool_redis_ops_total', 'Total Redis operations', ['operation', 'status']),
  redisOpsDuration: getOrCreateHistogram(
    'qaspa_pool_redis_ops_duration_seconds',
    'Redis operation duration',
    [0.001, 0.005, 0.01, 0.05, 0.1, 0.5],
    ['operation']
  ),
  redisConnectionStatus: getOrCreateGauge('qaspa_pool_redis_connected', 'Redis connection status (1=connected, 0=disconnected)'),

  // ==========================================================================
  // CIRCUIT BREAKER METRICS
  // ==========================================================================

  circuitBreakerState: getOrCreateGauge('qaspa_pool_circuit_breaker_state', 'Circuit breaker state (0=closed, 1=half-open, 2=open)'),
  circuitBreakerFailures: getOrCreateCounter('qaspa_pool_circuit_breaker_failures_total', 'Total circuit breaker failures'),

  // ==========================================================================
  // PAYOUT LOCKING METRICS
  // ==========================================================================

  minersPayoutLocked: getOrCreateGauge('qaspa_pool_miners_payout_locked', 'Number of miners currently locked for payout'),
  staleLockCleanups: getOrCreateCounter('qaspa_pool_stale_lock_cleanups_total', 'Total stale payout locks cleaned up'),

  // ==========================================================================
  // MULTI-INSTANCE METRICS
  // ==========================================================================

  // Job Cache
  redisJobCacheHits: getOrCreateCounter('qaspa_pool_redis_job_cache_hits_total', 'Redis job cache hits'),
  redisJobCacheMisses: getOrCreateCounter('qaspa_pool_redis_job_cache_misses_total', 'Redis job cache misses'),
  redisJobCacheFallbacks: getOrCreateCounter('qaspa_pool_redis_job_cache_fallbacks_total', 'Redis job cache local fallbacks'),
  redisJobCacheSize: getOrCreateGauge('qaspa_pool_redis_job_cache_local_size', 'Local job cache size'),

  // Ban List
  redisBanChecks: getOrCreateCounter('qaspa_pool_redis_ban_checks_total', 'Redis ban list checks', ['source']),
  redisBanEvents: getOrCreateCounter('qaspa_pool_redis_ban_events_total', 'Total ban events'),

  // Rate Limiting
  redisRateLimitChecks: getOrCreateCounter('qaspa_pool_redis_rate_limit_checks_total', 'Redis rate limit checks', ['result']),
  redisRateLimitedIPs: getOrCreateGauge('qaspa_pool_redis_rate_limited_ips', 'Number of IPs currently rate limited'),

  // Distributed Locking
  distributedLockAcquired: getOrCreateCounter('qaspa_pool_distributed_lock_acquired_total', 'Distributed locks acquired', ['resource']),
  distributedLockFailed: getOrCreateCounter('qaspa_pool_distributed_lock_failed_total', 'Distributed lock failures', ['resource']),
  distributedLockWaitTime: getOrCreateHistogram(
    'qaspa_pool_distributed_lock_wait_seconds',
    'Time waiting for distributed lock',
    [0.01, 0.05, 0.1, 0.5, 1, 5],
    ['resource']
  ),

  // Pub/Sub
  redisPubSubMessages: getOrCreateCounter('qaspa_pool_redis_pubsub_messages_total', 'Redis Pub/Sub messages', ['channel']),

  // Cross-Instance Job Lookups
  crossInstanceJobLookups: getOrCreateCounter('qaspa_pool_cross_instance_job_lookups_total', 'Cross-instance job lookups from Redis', ['result']),
};

/**
 * Get Prometheus metrics registry
 */
export function getRegistry(): Registry {
  return promClient.register;
}

/**
 * Create metrics HTTP handler
 */
export function getMetricsHandler(): (req: Request, res: Response) => void {
  return (_req: Request, res: Response): void => {
    void (async (): Promise<void> => {
      try {
        res.set('Content-Type', promClient.register.contentType);
        const metrics = await promClient.register.metrics();
        res.end(metrics);
      } catch (error) {
        res.status(500).end(String(error));
      }
    })();
  };
}

/**
 * Active metrics interval - guards against multiple intervals
 */
let metricsIntervalId: ReturnType<typeof setInterval> | null = null;

/**
 * Update template metrics periodically
 */
export function startMetricsUpdater(templateManager: TemplateManager): () => void {
  // Prevent multiple intervals - clean up existing one first
  if (metricsIntervalId !== null) {
    clearInterval(metricsIntervalId);
  }

  metricsIntervalId = setInterval((): void => {
    const template = templateManager.getCurrentTemplate();
    if (template) {
      const ageSeconds = (Date.now() - template.timestamp) / 1000;
      poolMetrics.templateAge.set(ageSeconds);
      poolMetrics.templateTransactions.set(template.block.transactions.length);
      poolMetrics.templateDaaScore.set(Number(template.block.header.daaScore));
    }
  }, 1000);

  // Return cleanup function
  return () => {
    if (metricsIntervalId !== null) {
      clearInterval(metricsIntervalId);
      metricsIntervalId = null;
    }
  };
}

/**
 * Record RPC latency
 */
export function recordRpcLatency(method: string, latencyMs: number): void {
  poolMetrics.rpcLatency.observe({ method }, latencyMs / 1000);
}

/**
 * Record database query metrics
 */
export function recordDbQuery(
  operation: string,
  durationMs: number,
  success: boolean
): void {
  poolMetrics.dbQueryDuration.observe({ operation }, durationMs / 1000);
  poolMetrics.dbQueryTotal.inc({ operation, status: success ? 'success' : 'error' });
}

/**
 * Record Redis operation metrics
 */
export function recordRedisOp(
  operation: string,
  durationMs: number,
  success: boolean
): void {
  poolMetrics.redisOpsDuration.observe({ operation }, durationMs / 1000);
  poolMetrics.redisOpsTotal.inc({ operation, status: success ? 'success' : 'error' });
}

/**
 * Update Redis connection status
 */
export function updateRedisConnectionStatus(connected: boolean): void {
  poolMetrics.redisConnectionStatus.set(connected ? 1 : 0);
}
