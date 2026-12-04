/**
 * Stratum Module
 *
 * TCP Stratum server for miner connections.
 */

export { StratumServer, type StratumStats } from './server';
export { StratumConnection, type ConnectionCallbacks, type StratumSubmitParams } from './connection';
export { JobManager, type StratumJob } from './jobs';
export { ShareValidator, type ShareSubmission, type ShareResult, type JobInfo } from './shares';
export { VariableDifficulty, type VardiffOptions } from './vardiff';
export { ConnectionProtection, type RateLimitConfig, type BanEntry, type ProtectionStats } from './protection';

// Multi-instance Redis components
export { redisJobCache, createJobInfo, type JobInfo as RedisJobInfo } from './redis-job-cache';
export { redisBanList, type BanEntry as RedisBanEntry } from './redis-ban-list';
export { RedisRateLimiter, type RateLimitConfig as RedisRateLimitConfig, type RateLimitResult } from './redis-rate-limiter';
