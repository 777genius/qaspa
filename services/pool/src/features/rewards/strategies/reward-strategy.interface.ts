/**
 * Reward Strategy Interface
 *
 * Strategy Pattern for reward distribution.
 * Allows adding new strategies without modifying existing code (OCP).
 */

// =============================================================================
// SHARE TYPES
// =============================================================================

export interface Share {
  id?: bigint;
  minerId: string;
  difficulty: number;
  daaScore: bigint;
  isValid: boolean;
  createdAt: Date;
}

export interface MinerShareStats {
  minerId: string;
  shareCount: number;
  totalDifficulty: bigint;
  percentage: number; // 0-100
}

export interface ShareWindow {
  shares: Share[];
  totalDifficulty: bigint;
  minerShares: Map<string, MinerShareStats>;
  uniqueMiners: number;
  windowStart: Date;
  windowEnd: Date;
}

// =============================================================================
// REWARD TYPES
// =============================================================================

export interface RewardContext {
  readonly blockHash: string;
  readonly blockDaaScore: bigint;
  readonly finderId: string;
  readonly shares: ShareWindow;
}

export interface RewardDistribution {
  /** Map of minerId -> reward amount (in sompi) */
  rewards: Map<string, bigint>;

  /** Pool fee collected (in sompi) */
  poolFeeAmount: bigint;

  /** Total amount distributed to miners (in sompi) */
  totalDistributed: bigint;

  /** Remainder from rounding (in sompi) */
  dustAmount: bigint;

  /** Strategy name used */
  strategyName: string;

  /** Additional metadata */
  metadata?: Record<string, unknown>;
}

// =============================================================================
// STRATEGY INTERFACE
// =============================================================================

/**
 * Strategy interface for reward distribution.
 *
 * Implementations:
 * - PPLNS: Pay Per Last N Shares - reward based on share contribution
 * - PPS: Pay Per Share - fixed payment per share (pool takes risk)
 * - SOLO: Solo mining - finder gets full reward
 */
export interface RewardStrategy {
  /** Strategy identifier */
  readonly name: string;

  /** Human-readable description */
  readonly description: string;

  /**
   * Calculate rewards for a confirmed block.
   *
   * @param blockReward - Total block reward (in sompi)
   * @param poolFeePercent - Pool fee percentage (0-100)
   * @param context - Reward context with block info and shares
   * @returns Distribution of rewards to miners
   */
  calculateRewards(
    blockReward: bigint,
    poolFeePercent: number,
    context: RewardContext
  ): Promise<RewardDistribution>;
}

// =============================================================================
// ERROR TYPES
// =============================================================================

export class RewardCalculationError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly context?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'RewardCalculationError';
  }
}

export class InsufficientSharesError extends RewardCalculationError {
  constructor(available: number, required: number) {
    super(
      `Insufficient shares for reward calculation: ${String(available)} < ${String(required)}`,
      'INSUFFICIENT_SHARES',
      { available, required }
    );
    this.name = 'InsufficientSharesError';
  }
}

export class InvalidConfigError extends RewardCalculationError {
  constructor(message: string, field: string) {
    super(message, 'INVALID_CONFIG', { field });
    this.name = 'InvalidConfigError';
  }
}
