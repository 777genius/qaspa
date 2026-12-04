/**
 * Rewards Feature Module
 *
 * Implements reward distribution for the mining pool:
 * - PPLNS (Pay Per Last N Shares)
 * - PPS (Pay Per Share)
 * - Solo (finder gets all)
 */

// Domain Layer - Entities with Prisma schema alignment
export {
  Share as ShareEntity,
  type ShareProps,
  MinerReward as MinerRewardEntity,
  type MinerRewardProps,
  RewardDistribution as RewardDistributionEntity,
  type RewardDistributionProps,
} from './domain/entities';

// Domain Layer - Repository Interfaces
export type {
  IShareRepository,
  MinerShareStats as DomainMinerShareStats,
  IRewardRepository,
} from './domain/repositories';

// Domain Layer - Events
export * from './domain/events';

// Application Layer
export * from './application';

// Infrastructure Layer
export * from './infrastructure';

// Strategies Layer (has its own Share, RewardDistribution types for strategy pattern)
export * from './strategies';
