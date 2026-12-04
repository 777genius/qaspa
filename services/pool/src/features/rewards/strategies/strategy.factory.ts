/**
 * Reward Strategy Factory
 *
 * Creates and manages reward strategies.
 * Allows runtime switching between strategies.
 */

import type { RewardStrategy } from './reward-strategy.interface';
import type { RewardStrategyType, RewardsConfig } from '../../../config/schema';
import { PplnsStrategy, type ShareRepository } from './pplns.strategy';
import { PpsStrategy } from './pps.strategy';
import { SoloStrategy } from './solo.strategy';

// =============================================================================
// FACTORY
// =============================================================================

export class RewardStrategyFactory {
  private strategies: Map<RewardStrategyType, RewardStrategy> = new Map();
  private initialized = false;

  constructor(
    private readonly config: RewardsConfig,
    private readonly shareRepo: ShareRepository
  ) {}

  /**
   * Initialize all strategies.
   * Call this during application startup.
   */
  initialize(): void {
    if (this.initialized) {
      return;
    }

    // Register PPLNS strategy
    this.strategies.set(
      'PPLNS',
      new PplnsStrategy(
        {
          windowSize: this.config.pplnsWindowSize,
          minSharesForPplns: this.config.minSharesForPplns,
        },
        this.shareRepo
      )
    );

    // Register PPS strategy
    if (this.config.ppsShareValue) {
      this.strategies.set(
        'PPS',
        new PpsStrategy({
          shareValue: BigInt(this.config.ppsShareValue),
        })
      );
    }

    // Register Solo strategy
    this.strategies.set('SOLO', new SoloStrategy());

    this.initialized = true;
  }

  /**
   * Get strategy by type.
   */
  getStrategy(type: RewardStrategyType): RewardStrategy {
    if (!this.initialized) {
      this.initialize();
    }

    const strategy = this.strategies.get(type);

    if (!strategy) {
      throw new Error(`Unknown or unconfigured reward strategy: ${type}`);
    }

    return strategy;
  }

  /**
   * Get the currently configured strategy.
   */
  getCurrentStrategy(): RewardStrategy {
    return this.getStrategy(this.config.strategy);
  }

  /**
   * Get list of available strategies.
   */
  getAvailableStrategies(): RewardStrategyType[] {
    if (!this.initialized) {
      this.initialize();
    }

    return [...this.strategies.keys()];
  }

  /**
   * Check if a strategy is available.
   */
  hasStrategy(type: RewardStrategyType): boolean {
    if (!this.initialized) {
      this.initialize();
    }

    return this.strategies.has(type);
  }

  /**
   * Register a custom strategy.
   */
  registerStrategy(type: RewardStrategyType, strategy: RewardStrategy): void {
    this.strategies.set(type, strategy);
  }
}

// =============================================================================
// FACTORY HELPER
// =============================================================================

/**
 * Create a strategy factory with default configuration.
 */
export function createStrategyFactory(
  config: RewardsConfig,
  shareRepo: ShareRepository
): RewardStrategyFactory {
  const factory = new RewardStrategyFactory(config, shareRepo);
  factory.initialize();
  return factory;
}
