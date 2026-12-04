# Phase 3: Reward Strategies

**Technical Specification**

| Field | Value |
|-------|-------|
| Phase | 3 of 6 |
| Duration | 4 days |
| Dependencies | Phase 1 (Infrastructure) |
| Owner | Backend Team |

---

## Table of Contents

1. [Overview](#overview)
2. [Strategy Pattern Architecture](#strategy-pattern-architecture)
3. [Strategy Interface](#strategy-interface)
4. [PPLNS Strategy](#pplns-strategy)
5. [PPS Strategy](#pps-strategy)
6. [Solo Strategy](#solo-strategy)
7. [Strategy Factory](#strategy-factory)
8. [Reward Service](#reward-service)
9. [Share Repository](#share-repository)
10. [Edge Cases & Error Handling](#edge-cases--error-handling)
11. [Metrics & Monitoring](#metrics--monitoring)
12. [Unit Tests](#unit-tests)

---

## Overview

### What We're Building

A flexible reward distribution system using the **Strategy Pattern** that supports:

- **PPLNS (Pay Per Last N Shares)** — fair, risk-distributed
- **PPS (Pay Per Share)** — fixed payment, pool takes risk
- **Solo** — winner takes all (current behavior)

### Design Goals

| Goal | How We Achieve It |
|------|-------------------|
| **Extensibility** | New strategies added without modifying existing code (OCP) |
| **Testability** | Each strategy testable in isolation |
| **Runtime Switching** | Strategy selected via config, no restart needed |
| **Accuracy** | BigInt math, explicit dust handling |
| **Observability** | Per-strategy metrics, audit trail |

### Directory Structure

```
src/features/rewards/
├── index.ts                           # Public exports
├── domain/
│   ├── reward.entity.ts               # Reward value objects
│   ├── share-window.ts                # Share aggregation types
│   └── events/
│       ├── reward-calculated.event.ts
│       └── reward-distributed.event.ts
├── application/
│   ├── reward.service.ts              # Orchestration
│   └── handlers/
│       └── on-block-confirmed.handler.ts
├── infrastructure/
│   ├── postgres-reward.repository.ts
│   └── postgres-share.repository.ts
└── strategies/
    ├── reward-strategy.interface.ts   # Strategy contract
    ├── pplns.strategy.ts              # PPLNS implementation
    ├── pps.strategy.ts                # PPS implementation
    ├── solo.strategy.ts               # Solo implementation
    └── strategy.factory.ts            # Factory + registry
```

---

## Strategy Pattern Architecture

### Class Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                        RewardService                             │
│  - strategyFactory: RewardStrategyFactory                       │
│  - rewardRepo: RewardRepository                                  │
│  - shareRepo: ShareRepository                                    │
│  + processBlockReward(event: BlockConfirmedEvent): Promise<void>│
└─────────────────────────────────────────────────────────────────┘
                                │
                                │ uses
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                    RewardStrategyFactory                         │
│  - strategies: Map<StrategyType, RewardStrategy>                │
│  + registerStrategy(type, strategy): void                        │
│  + getStrategy(type): RewardStrategy                             │
└─────────────────────────────────────────────────────────────────┘
                                │
                                │ creates
                                ▼
              ┌─────────────────────────────────┐
              │     <<interface>>                │
              │      RewardStrategy              │
              │  + name: string                  │
              │  + description: string           │
              │  + calculateRewards(): Promise   │
              └─────────────────────────────────┘
                         ▲
          ┌──────────────┼──────────────┐
          │              │              │
┌─────────────────┐ ┌─────────────────┐ ┌─────────────────┐
│  PplnsStrategy  │ │   PpsStrategy   │ │  SoloStrategy   │
│                 │ │                 │ │                 │
│  windowSize: N  │ │  shareValue: n  │ │  (no config)    │
└─────────────────┘ └─────────────────┘ └─────────────────┘
```

### Sequence Diagram: Reward Distribution

```
BlockConfirmationService     RewardService        StrategyFactory        PPLNSStrategy         ShareRepo
         │                        │                      │                     │                   │
         │  BlockConfirmedEvent   │                      │                     │                   │
         │───────────────────────>│                      │                     │                   │
         │                        │                      │                     │                   │
         │                        │  getStrategy('PPLNS')│                     │                   │
         │                        │─────────────────────>│                     │                   │
         │                        │                      │                     │                   │
         │                        │  <─ PPLNSStrategy ───│                     │                   │
         │                        │                      │                     │                   │
         │                        │          calculateRewards(...)             │                   │
         │                        │────────────────────────────────────────────>│                  │
         │                        │                      │                     │                   │
         │                        │                      │                     │  getLastNShares() │
         │                        │                      │                     │──────────────────>│
         │                        │                      │                     │                   │
         │                        │                      │                     │  <── shares[] ────│
         │                        │                      │                     │                   │
         │                        │                      │                     │  aggregate()      │
         │                        │                      │                     │─────┐             │
         │                        │                      │                     │     │             │
         │                        │                      │                     │<────┘             │
         │                        │                      │                     │                   │
         │                        │  <── RewardDistribution ───────────────────│                   │
         │                        │                      │                     │                   │
         │                        │  saveDistribution()  │                     │                   │
         │                        │  updateBalances()    │                     │                   │
         │                        │                      │                     │                   │
         │  <── done ─────────────│                      │                     │                   │
```

---

## Strategy Interface

### File: `src/features/rewards/strategies/reward-strategy.interface.ts`

```typescript
/**
 * Core strategy interface for reward distribution algorithms.
 *
 * Design rationale:
 * - Uses bigint for all monetary values (sompi precision)
 * - Async to support strategies needing DB/external lookups
 * - Immutable RewardContext prevents side effects
 *
 * @example
 * const strategy = factory.getStrategy('PPLNS');
 * const distribution = await strategy.calculateRewards(
 *   500_000_000n,  // 5 QAS
 *   1,             // 1% pool fee
 *   context
 * );
 */
export interface RewardStrategy {
  /**
   * Unique identifier for the strategy (e.g., 'PPLNS', 'PPS', 'SOLO')
   */
  readonly name: string;

  /**
   * Human-readable description for admin UI
   */
  readonly description: string;

  /**
   * Calculate reward distribution for a confirmed block.
   *
   * @param blockReward - Total block reward in sompi (coinbase amount)
   * @param poolFee - Pool fee percentage (0-100, e.g., 1 = 1%)
   * @param context - Block and share context for calculation
   * @returns Distribution of rewards to miners
   * @throws StrategyCalculationError if calculation fails
   */
  calculateRewards(
    blockReward: bigint,
    poolFee: number,
    context: RewardContext
  ): Promise<RewardDistribution>;

  /**
   * Validate configuration for this strategy.
   * Called during startup to fail fast on misconfiguration.
   */
  validateConfig?(): void;
}

/**
 * Immutable context for reward calculation.
 * Contains all data needed to calculate rewards for a single block.
 */
export interface RewardContext {
  /** Block hash (for audit trail) */
  readonly blockHash: string;

  /** Block DAA score (for share window queries) */
  readonly blockDaaScore: bigint;

  /** Miner who found the block (fallback recipient) */
  readonly finderId: string;

  /** Aggregated share data for the calculation window */
  readonly shares: ShareWindow;
}

/**
 * Pre-aggregated share statistics for the calculation window.
 */
export interface ShareWindow {
  /** Raw shares in the window (may be empty for some strategies) */
  readonly shares: ReadonlyArray<Share>;

  /** Total difficulty of all shares in window */
  readonly totalDifficulty: bigint;

  /** Per-miner aggregated statistics */
  readonly minerShares: ReadonlyMap<string, MinerShareStats>;

  /** Number of unique miners in window */
  readonly uniqueMiners: number;

  /** Timestamp range of the window */
  readonly windowStart: Date;
  readonly windowEnd: Date;
}

/**
 * Per-miner statistics within a share window.
 */
export interface MinerShareStats {
  readonly minerId: string;
  readonly shareCount: number;
  readonly totalDifficulty: bigint;
  /** Percentage of total difficulty (0-100, 2 decimal precision) */
  readonly percentage: number;
}

/**
 * Share record from database.
 */
export interface Share {
  readonly id: bigint;
  readonly minerId: string;
  readonly difficulty: number;
  readonly daaScore: bigint;
  readonly isValid: boolean;
  readonly createdAt: Date;
}

/**
 * Result of reward calculation.
 */
export interface RewardDistribution {
  /** Map of minerId → reward amount in sompi */
  readonly rewards: ReadonlyMap<string, bigint>;

  /** Amount kept by pool as fee (in sompi) */
  readonly poolFeeAmount: bigint;

  /** Total amount distributed to miners */
  readonly totalDistributed: bigint;

  /** Amount lost to rounding (should be < number of miners) */
  readonly dustAmount: bigint;

  /** Strategy that produced this distribution */
  readonly strategyName: string;

  /** Calculation metadata for debugging */
  readonly metadata: DistributionMetadata;
}

export interface DistributionMetadata {
  readonly calculationTimeMs: number;
  readonly sharesConsidered: number;
  readonly minerCount: number;
  readonly windowSizeActual: number;
}
```

### Error Types

```typescript
// src/features/rewards/strategies/errors.ts

export class StrategyError extends Error {
  constructor(
    message: string,
    public readonly strategyName: string,
    public readonly blockHash: string,
    public readonly cause?: Error
  ) {
    super(`[${strategyName}] ${message}`);
    this.name = 'StrategyError';
  }
}

export class InsufficientSharesError extends StrategyError {
  constructor(
    strategyName: string,
    blockHash: string,
    public readonly required: number,
    public readonly actual: number
  ) {
    super(
      `Insufficient shares: required ${required}, got ${actual}`,
      strategyName,
      blockHash
    );
    this.name = 'InsufficientSharesError';
  }
}

export class InvalidConfigError extends StrategyError {
  constructor(strategyName: string, message: string) {
    super(message, strategyName, '');
    this.name = 'InvalidConfigError';
  }
}
```

---

## PPLNS Strategy

### Overview

**Pay Per Last N Shares** rewards miners based on their share contribution in a sliding window before the block was found. This is the most common pool strategy because:

1. **Fair** — reward proportional to work
2. **Hop-resistant** — window smooths out pool hopping
3. **Risk-distributed** — variance shared among miners

### Algorithm

```
1. Get last N shares before blockDaaScore
2. Aggregate shares by miner (sum difficulty)
3. Calculate pool fee
4. Distribute remaining proportionally:
   minerReward = distributable × (minerDifficulty / totalDifficulty)
5. Handle dust (rounding remainder)
```

### File: `src/features/rewards/strategies/pplns.strategy.ts`

```typescript
import { Mutex } from 'async-mutex';
import {
  RewardStrategy,
  RewardContext,
  RewardDistribution,
  Share,
  MinerShareStats,
  DistributionMetadata,
} from './reward-strategy.interface';
import { ShareRepository } from '../infrastructure/postgres-share.repository';
import { InsufficientSharesError, InvalidConfigError } from './errors';
import { Logger } from '@/shared/logger';

const logger = new Logger('PPLNSStrategy');

/**
 * PPLNS Configuration
 */
export interface PplnsConfig {
  /** Number of shares in the sliding window */
  windowSize: number;

  /** Minimum shares required to use PPLNS (fallback to Solo if less) */
  minSharesForPplns: number;

  /** How to handle dust: 'top_miner' | 'pool_fee' | 'finder' */
  dustPolicy: 'top_miner' | 'pool_fee' | 'finder';
}

const DEFAULT_CONFIG: PplnsConfig = {
  windowSize: 100_000,
  minSharesForPplns: 10,
  dustPolicy: 'top_miner',
};

/**
 * PPLNS (Pay Per Last N Shares) reward distribution strategy.
 *
 * Distributes block reward proportionally based on share contribution
 * in the last N shares before the block was found.
 *
 * @example
 * ```
 * Window: [share1, share2, share3, ..., shareN]
 *         └─────────────────────────────────────┘
 *                    Before block found
 *
 * Miner A: 30% of difficulty → 30% of reward
 * Miner B: 70% of difficulty → 70% of reward
 * ```
 */
export class PplnsStrategy implements RewardStrategy {
  readonly name = 'PPLNS';
  readonly description = 'Pay Per Last N Shares - reward based on share contribution';

  private readonly config: PplnsConfig;

  constructor(
    config: Partial<PplnsConfig>,
    private readonly shareRepo: ShareRepository
  ) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.validateConfig();
  }

  validateConfig(): void {
    if (this.config.windowSize < 1) {
      throw new InvalidConfigError(this.name, 'windowSize must be >= 1');
    }
    if (this.config.minSharesForPplns < 1) {
      throw new InvalidConfigError(this.name, 'minSharesForPplns must be >= 1');
    }
    if (this.config.windowSize < this.config.minSharesForPplns) {
      throw new InvalidConfigError(
        this.name,
        'windowSize must be >= minSharesForPplns'
      );
    }
  }

  async calculateRewards(
    blockReward: bigint,
    poolFee: number,
    context: RewardContext
  ): Promise<RewardDistribution> {
    const startTime = performance.now();

    logger.debug('Calculating PPLNS rewards', {
      blockHash: context.blockHash,
      blockReward: blockReward.toString(),
      poolFee,
      windowSize: this.config.windowSize,
    });

    // 1. Fetch share window
    const shares = await this.getShareWindow(context.blockDaaScore);

    // 2. Check minimum shares threshold
    if (shares.length < this.config.minSharesForPplns) {
      logger.warn('Insufficient shares for PPLNS, falling back to finder', {
        blockHash: context.blockHash,
        sharesFound: shares.length,
        required: this.config.minSharesForPplns,
      });
      return this.fallbackToSolo(blockReward, poolFee, context, startTime);
    }

    // 3. Aggregate by miner
    const minerStats = this.aggregateByMiner(shares);

    // 4. Calculate fee and distributable amount
    const feeAmount = this.calculateFee(blockReward, poolFee);
    const distributable = blockReward - feeAmount;

    // 5. Calculate total difficulty
    const totalDifficulty = [...minerStats.values()].reduce(
      (sum, stat) => sum + stat.totalDifficulty,
      0n
    );

    if (totalDifficulty === 0n) {
      logger.error('Total difficulty is zero, falling back to finder', {
        blockHash: context.blockHash,
      });
      return this.fallbackToSolo(blockReward, poolFee, context, startTime);
    }

    // 6. Distribute proportionally
    const rewards = new Map<string, bigint>();
    let totalDistributed = 0n;

    for (const [minerId, stats] of minerStats) {
      // reward = distributable * minerDifficulty / totalDifficulty
      // Use multiplication first to maintain precision
      const reward = (distributable * stats.totalDifficulty) / totalDifficulty;

      if (reward > 0n) {
        rewards.set(minerId, reward);
        totalDistributed += reward;
      }
    }

    // 7. Handle dust
    const dust = distributable - totalDistributed;
    this.handleDust(dust, rewards, minerStats, context.finderId, feeAmount);

    const calculationTimeMs = performance.now() - startTime;

    logger.info('PPLNS rewards calculated', {
      blockHash: context.blockHash,
      minerCount: rewards.size,
      totalDistributed: totalDistributed.toString(),
      dustAmount: dust.toString(),
      calculationTimeMs,
    });

    return {
      rewards,
      poolFeeAmount: feeAmount,
      totalDistributed: distributable,
      dustAmount: dust,
      strategyName: this.name,
      metadata: {
        calculationTimeMs,
        sharesConsidered: shares.length,
        minerCount: rewards.size,
        windowSizeActual: shares.length,
      },
    };
  }

  /**
   * Get the last N shares before the specified DAA score.
   */
  private async getShareWindow(beforeDaaScore: bigint): Promise<Share[]> {
    return this.shareRepo.getLastNShares(
      this.config.windowSize,
      beforeDaaScore
    );
  }

  /**
   * Aggregate shares by miner, calculating total difficulty per miner.
   */
  private aggregateByMiner(shares: Share[]): Map<string, MinerShareStats> {
    const stats = new Map<string, MinerShareStats>();
    let totalDifficulty = 0n;

    // First pass: aggregate
    for (const share of shares) {
      // Skip invalid shares
      if (!share.isValid || share.difficulty <= 0) {
        continue;
      }

      const difficulty = BigInt(Math.floor(share.difficulty));
      const existing = stats.get(share.minerId);

      if (existing) {
        stats.set(share.minerId, {
          ...existing,
          shareCount: existing.shareCount + 1,
          totalDifficulty: existing.totalDifficulty + difficulty,
          percentage: 0, // Calculated in second pass
        });
      } else {
        stats.set(share.minerId, {
          minerId: share.minerId,
          shareCount: 1,
          totalDifficulty: difficulty,
          percentage: 0,
        });
      }

      totalDifficulty += difficulty;
    }

    // Second pass: calculate percentages
    for (const [minerId, stat] of stats) {
      const percentage =
        Number((stat.totalDifficulty * 10000n) / totalDifficulty) / 100;
      stats.set(minerId, { ...stat, percentage });
    }

    return stats;
  }

  /**
   * Calculate pool fee amount.
   * Fee is calculated before distribution to ensure exact percentage.
   */
  private calculateFee(blockReward: bigint, poolFeePercent: number): bigint {
    if (poolFeePercent <= 0) return 0n;
    if (poolFeePercent >= 100) return blockReward;

    // fee = reward * feePercent / 100
    // Using integer math: fee = reward * (feePercent * 100) / 10000
    const feeMultiplier = BigInt(Math.floor(poolFeePercent * 100));
    return (blockReward * feeMultiplier) / 10000n;
  }

  /**
   * Handle dust (rounding remainder) according to policy.
   */
  private handleDust(
    dust: bigint,
    rewards: Map<string, bigint>,
    minerStats: Map<string, MinerShareStats>,
    finderId: string,
    poolFeeAmount: bigint
  ): void {
    if (dust <= 0n) return;

    switch (this.config.dustPolicy) {
      case 'top_miner': {
        // Give dust to miner with highest contribution
        // Use safe BigInt comparison (Number() can overflow for large values)
        const topMiner = [...minerStats.entries()].sort((a, b) => {
          const aDiff = a[1].totalDifficulty;
          const bDiff = b[1].totalDifficulty;
          return bDiff > aDiff ? 1 : bDiff < aDiff ? -1 : 0;
        })[0];

        if (topMiner) {
          const current = rewards.get(topMiner[0]) ?? 0n;
          rewards.set(topMiner[0], current + dust);
        }
        break;
      }

      case 'finder': {
        // Give dust to block finder
        const current = rewards.get(finderId) ?? 0n;
        rewards.set(finderId, current + dust);
        break;
      }

      case 'pool_fee':
        // Dust goes to pool (already not in rewards)
        // No action needed
        break;
    }
  }

  /**
   * Fallback to solo distribution when PPLNS requirements not met.
   */
  private fallbackToSolo(
    blockReward: bigint,
    poolFee: number,
    context: RewardContext,
    startTime: number
  ): RewardDistribution {
    const feeAmount = this.calculateFee(blockReward, poolFee);
    const reward = blockReward - feeAmount;

    return {
      rewards: new Map([[context.finderId, reward]]),
      poolFeeAmount: feeAmount,
      totalDistributed: reward,
      dustAmount: 0n,
      strategyName: `${this.name}(solo_fallback)`,
      metadata: {
        calculationTimeMs: performance.now() - startTime,
        sharesConsidered: 0,
        minerCount: 1,
        windowSizeActual: 0,
      },
    };
  }
}
```

### PPLNS Window Size Considerations

| Window Size | Pros | Cons |
|-------------|------|------|
| **Small (1K-10K)** | Fast variance, quick payouts | Easy to hop, unfair |
| **Medium (50K-100K)** | Balanced | Good default |
| **Large (500K+)** | Hop-resistant | Slow for new miners |

**Recommended:** `windowSize = networkDifficulty * 2` or fixed 100K shares.

---

## PPS Strategy

### Overview

**Pay Per Share** pays a fixed amount for each share, regardless of whether blocks are found. The pool takes on all variance risk.

### Algorithm

```
1. Calculate share value: typically expectedBlockReward / expectedSharesPerBlock
2. For each miner: reward = shareValue × shareCount
3. Pool pays from reserves if total > block reward
```

### File: `src/features/rewards/strategies/pps.strategy.ts`

```typescript
import {
  RewardStrategy,
  RewardContext,
  RewardDistribution,
} from './reward-strategy.interface';
import { InvalidConfigError } from './errors';
import { Logger } from '@/shared/logger';

const logger = new Logger('PPSStrategy');

export interface PpsConfig {
  /** Fixed payment per share difficulty unit (in sompi) */
  shareValue: bigint;

  /** Maximum total payout per block (pool safety limit) */
  maxPayoutPerBlock?: bigint;
}

/**
 * PPS (Pay Per Share) reward distribution strategy.
 *
 * Pays fixed amount per share regardless of blocks found.
 * Pool assumes all variance risk.
 *
 * WARNING: Requires careful shareValue calculation and pool reserves.
 *
 * @example
 * ```
 * Share value: 1000 sompi per difficulty unit
 * Miner A: 100 shares × 50 diff = 5000 difficulty → 5,000,000 sompi
 * Miner B: 200 shares × 25 diff = 5000 difficulty → 5,000,000 sompi
 * ```
 */
export class PpsStrategy implements RewardStrategy {
  readonly name = 'PPS';
  readonly description = 'Pay Per Share - fixed payment per share';

  constructor(private readonly config: PpsConfig) {
    this.validateConfig();
  }

  validateConfig(): void {
    if (this.config.shareValue <= 0n) {
      throw new InvalidConfigError(this.name, 'shareValue must be > 0');
    }
  }

  async calculateRewards(
    blockReward: bigint,
    poolFee: number,
    context: RewardContext
  ): Promise<RewardDistribution> {
    const startTime = performance.now();

    logger.debug('Calculating PPS rewards', {
      blockHash: context.blockHash,
      shareValue: this.config.shareValue.toString(),
    });

    const rewards = new Map<string, bigint>();
    let totalCalculated = 0n;

    // Calculate reward for each miner based on their shares
    for (const [minerId, stats] of context.shares.minerShares) {
      // reward = shareValue × totalDifficulty
      const reward = this.config.shareValue * stats.totalDifficulty;
      rewards.set(minerId, reward);
      totalCalculated += reward;
    }

    // Apply max payout limit if configured
    if (
      this.config.maxPayoutPerBlock &&
      totalCalculated > this.config.maxPayoutPerBlock
    ) {
      logger.warn('PPS payout exceeds maximum, scaling down', {
        calculated: totalCalculated.toString(),
        maximum: this.config.maxPayoutPerBlock.toString(),
      });

      const scaleFactor =
        (this.config.maxPayoutPerBlock * 10000n) / totalCalculated;

      for (const [minerId, reward] of rewards) {
        const scaledReward = (reward * scaleFactor) / 10000n;
        rewards.set(minerId, scaledReward);
      }

      totalCalculated = this.config.maxPayoutPerBlock;
    }

    // Pool fee is separate in PPS (pool profit = blockReward - totalPaid)
    const poolProfit = blockReward - totalCalculated;
    const feeAmount = poolProfit > 0n ? poolProfit : 0n;

    const calculationTimeMs = performance.now() - startTime;

    logger.info('PPS rewards calculated', {
      blockHash: context.blockHash,
      minerCount: rewards.size,
      totalPaid: totalCalculated.toString(),
      poolProfit: poolProfit.toString(),
    });

    return {
      rewards,
      poolFeeAmount: feeAmount,
      totalDistributed: totalCalculated,
      dustAmount: 0n,
      strategyName: this.name,
      metadata: {
        calculationTimeMs,
        sharesConsidered: context.shares.shares.length,
        minerCount: rewards.size,
        windowSizeActual: context.shares.shares.length,
      },
    };
  }
}
```

### PPS Risk Considerations

| Scenario | Pool Impact |
|----------|-------------|
| Lucky streak (more blocks) | Pool profits |
| Unlucky streak (fewer blocks) | Pool loses money |
| Large miner joins | High share volume, higher payout |

**Mitigation:**
- Maintain healthy reserves (3-6 months of payouts)
- Set conservative shareValue
- Implement maxPayoutPerBlock safety

---

## Solo Strategy

### Overview

**Solo Mining** gives the entire block reward (minus pool fee) to the miner who found the block. This is the current behavior and serves as a fallback.

### File: `src/features/rewards/strategies/solo.strategy.ts`

```typescript
import {
  RewardStrategy,
  RewardContext,
  RewardDistribution,
} from './reward-strategy.interface';
import { Logger } from '@/shared/logger';

const logger = new Logger('SoloStrategy');

/**
 * Solo mining reward distribution strategy.
 *
 * Block finder receives entire reward (minus pool fee).
 * Simple, but high variance for individual miners.
 *
 * Use cases:
 * - Fallback when other strategies fail
 * - Large miners who prefer solo
 * - Testing and development
 */
export class SoloStrategy implements RewardStrategy {
  readonly name = 'SOLO';
  readonly description = 'Solo mining - finder gets full reward';

  async calculateRewards(
    blockReward: bigint,
    poolFee: number,
    context: RewardContext
  ): Promise<RewardDistribution> {
    const startTime = performance.now();

    logger.debug('Calculating Solo rewards', {
      blockHash: context.blockHash,
      finderId: context.finderId,
    });

    // Calculate pool fee
    const feeMultiplier = BigInt(Math.floor(poolFee * 100));
    const feeAmount = (blockReward * feeMultiplier) / 10000n;
    const reward = blockReward - feeAmount;

    const calculationTimeMs = performance.now() - startTime;

    logger.info('Solo reward calculated', {
      blockHash: context.blockHash,
      finderId: context.finderId,
      reward: reward.toString(),
    });

    return {
      rewards: new Map([[context.finderId, reward]]),
      poolFeeAmount: feeAmount,
      totalDistributed: reward,
      dustAmount: 0n,
      strategyName: this.name,
      metadata: {
        calculationTimeMs,
        sharesConsidered: 0,
        minerCount: 1,
        windowSizeActual: 0,
      },
    };
  }
}
```

---

## Strategy Factory

### File: `src/features/rewards/strategies/strategy.factory.ts`

```typescript
import { RewardStrategy } from './reward-strategy.interface';
import { PplnsStrategy, PplnsConfig } from './pplns.strategy';
import { PpsStrategy, PpsConfig } from './pps.strategy';
import { SoloStrategy } from './solo.strategy';
import { ShareRepository } from '../infrastructure/postgres-share.repository';
import { Logger } from '@/shared/logger';

const logger = new Logger('RewardStrategyFactory');

export type StrategyType = 'PPLNS' | 'PPS' | 'SOLO';

export interface StrategyConfig {
  pplns?: Partial<PplnsConfig>;
  pps?: Partial<PpsConfig>;
}

/**
 * Factory for creating and managing reward strategies.
 *
 * Implements the Factory + Registry pattern for:
 * - Lazy initialization of strategies
 * - Runtime strategy switching
 * - Configuration validation at startup
 *
 * @example
 * ```typescript
 * const factory = createStrategyFactory(config, shareRepo);
 * const strategy = factory.getStrategy('PPLNS');
 * const distribution = await strategy.calculateRewards(...);
 * ```
 */
export class RewardStrategyFactory {
  private readonly strategies = new Map<StrategyType, RewardStrategy>();
  private initialized = false;

  constructor(
    private readonly config: StrategyConfig,
    private readonly shareRepo: ShareRepository
  ) {}

  /**
   * Initialize all strategies.
   * Call once at startup to validate configuration.
   */
  initialize(): void {
    if (this.initialized) return;

    logger.info('Initializing reward strategies');

    // Always register Solo (fallback)
    this.strategies.set('SOLO', new SoloStrategy());

    // Register PPLNS if configured
    if (this.config.pplns) {
      try {
        const pplns = new PplnsStrategy(this.config.pplns, this.shareRepo);
        this.strategies.set('PPLNS', pplns);
        logger.info('PPLNS strategy registered', { config: this.config.pplns });
      } catch (error) {
        logger.error('Failed to initialize PPLNS strategy', { error });
        throw error;
      }
    }

    // Register PPS if configured
    if (this.config.pps?.shareValue) {
      try {
        const pps = new PpsStrategy({
          shareValue: this.config.pps.shareValue,
          maxPayoutPerBlock: this.config.pps.maxPayoutPerBlock,
        });
        this.strategies.set('PPS', pps);
        logger.info('PPS strategy registered', { config: this.config.pps });
      } catch (error) {
        logger.error('Failed to initialize PPS strategy', { error });
        throw error;
      }
    }

    this.initialized = true;
    logger.info('Strategy factory initialized', {
      available: this.getAvailableStrategies(),
    });
  }

  /**
   * Get a strategy by type.
   *
   * @throws Error if strategy not registered or not initialized
   */
  getStrategy(type: StrategyType): RewardStrategy {
    if (!this.initialized) {
      throw new Error('StrategyFactory not initialized. Call initialize() first.');
    }

    const strategy = this.strategies.get(type);
    if (!strategy) {
      throw new Error(
        `Strategy '${type}' not available. ` +
        `Registered: ${this.getAvailableStrategies().join(', ')}`
      );
    }

    return strategy;
  }

  /**
   * Get list of available strategy types.
   */
  getAvailableStrategies(): StrategyType[] {
    return [...this.strategies.keys()];
  }

  /**
   * Check if a strategy is available.
   */
  hasStrategy(type: StrategyType): boolean {
    return this.strategies.has(type);
  }
}

/**
 * Create and initialize a strategy factory.
 * Convenience function for dependency injection.
 */
export function createStrategyFactory(
  config: StrategyConfig,
  shareRepo: ShareRepository
): RewardStrategyFactory {
  const factory = new RewardStrategyFactory(config, shareRepo);
  factory.initialize();
  return factory;
}
```

---

## Reward Service

### File: `src/features/rewards/application/reward.service.ts`

```typescript
import { Mutex } from 'async-mutex';
import { RewardStrategyFactory, StrategyType } from '../strategies/strategy.factory';
import { RewardDistribution, RewardContext, ShareWindow } from '../strategies/reward-strategy.interface';
import { RewardRepository } from '../infrastructure/reward.repository';
import { ShareRepository } from '../infrastructure/postgres-share.repository';
import { MinerRepository } from '@/features/miners/infrastructure/miner.repository';
import { EventBus } from '@/shared/events';
import { RewardDistributedEvent } from '../domain/events/reward-distributed.event';
import { BlockConfirmedEvent } from '@/features/blocks/domain/events/block-confirmed.event';
import { Logger } from '@/shared/logger';
import { metrics } from '@/shared/metrics';

const logger = new Logger('RewardService');

export interface RewardServiceConfig {
  strategy: StrategyType;
  poolFeePercent: number;
  pplnsWindowSize: number;
}

/**
 * Orchestrates reward distribution for confirmed blocks.
 *
 * Responsibilities:
 * - Receives BlockConfirmedEvent
 * - Builds reward context (share window)
 * - Delegates to appropriate strategy
 * - Persists distribution
 * - Updates miner balances
 * - Emits RewardDistributedEvent
 *
 * Concurrency:
 * - Uses mutex to prevent parallel processing of same block
 * - Database transactions for atomic balance updates
 */
export class RewardService {
  private readonly processingMutex = new Mutex();
  private readonly processedBlocks = new Set<string>();

  constructor(
    private readonly strategyFactory: RewardStrategyFactory,
    private readonly rewardRepo: RewardRepository,
    private readonly shareRepo: ShareRepository,
    private readonly minerRepo: MinerRepository,
    private readonly eventBus: EventBus,
    private readonly config: RewardServiceConfig
  ) {}

  /**
   * Process rewards for a confirmed block.
   *
   * @param event - Block confirmation event
   * @throws Error if distribution fails (will be retried)
   */
  async processBlockReward(event: BlockConfirmedEvent): Promise<void> {
    const { blockHash, blockDaaScore, minerId: finderId, reward: blockReward } = event;

    // Prevent duplicate processing
    if (this.processedBlocks.has(blockHash)) {
      logger.warn('Block already processed, skipping', { blockHash });
      return;
    }

    // Acquire mutex to prevent parallel processing
    await this.processingMutex.runExclusive(async () => {
      const startTime = performance.now();

      try {
        logger.info('Processing block reward', {
          blockHash,
          blockReward: blockReward.toString(),
          strategy: this.config.strategy,
        });

        // 1. Check if already distributed (DB check for persistence)
        const existing = await this.rewardRepo.getDistribution(blockHash);
        if (existing) {
          logger.warn('Distribution already exists in DB', { blockHash });
          this.processedBlocks.add(blockHash);
          return;
        }

        // 2. Get strategy
        const strategy = this.strategyFactory.getStrategy(this.config.strategy);

        // 3. Build context
        const context = await this.buildRewardContext(
          blockHash,
          BigInt(blockDaaScore),
          finderId
        );

        // 4. Calculate rewards
        const distribution = await strategy.calculateRewards(
          BigInt(blockReward),
          this.config.poolFeePercent,
          context
        );

        // 5. Persist in transaction
        await this.persistDistribution(blockHash, distribution);

        // 6. Update in-memory cache
        this.processedBlocks.add(blockHash);

        // 7. Record metrics
        const duration = performance.now() - startTime;
        this.recordMetrics(distribution, duration);

        // 8. Emit event
        await this.eventBus.emit(
          new RewardDistributedEvent({
            blockHash,
            strategy: strategy.name,
            distribution,
          })
        );

        logger.info('Block reward processed successfully', {
          blockHash,
          minerCount: distribution.rewards.size,
          totalDistributed: distribution.totalDistributed.toString(),
          durationMs: duration.toFixed(2),
        });
      } catch (error) {
        logger.error('Failed to process block reward', {
          blockHash,
          error: error instanceof Error ? error.message : String(error),
        });

        metrics.rewardDistributionErrors.inc({
          strategy: this.config.strategy,
        });

        throw error;
      }
    });
  }

  /**
   * Build reward context with share window.
   */
  private async buildRewardContext(
    blockHash: string,
    blockDaaScore: bigint,
    finderId: string
  ): Promise<RewardContext> {
    // Get shares window based on strategy
    const shares = await this.getShareWindow(blockDaaScore);

    return {
      blockHash,
      blockDaaScore,
      finderId,
      shares,
    };
  }

  /**
   * Get share window for PPLNS calculation.
   */
  private async getShareWindow(beforeDaaScore: bigint): Promise<ShareWindow> {
    const shares = await this.shareRepo.getLastNShares(
      this.config.pplnsWindowSize,
      beforeDaaScore
    );

    // Aggregate by miner
    const minerShares = new Map<string, { minerId: string; shareCount: number; totalDifficulty: bigint; percentage: number }>();
    let totalDifficulty = 0n;

    for (const share of shares) {
      if (!share.isValid) continue;

      const diff = BigInt(Math.floor(share.difficulty));
      totalDifficulty += diff;

      const existing = minerShares.get(share.minerId);
      if (existing) {
        existing.shareCount++;
        existing.totalDifficulty += diff;
      } else {
        minerShares.set(share.minerId, {
          minerId: share.minerId,
          shareCount: 1,
          totalDifficulty: diff,
          percentage: 0,
        });
      }
    }

    // Calculate percentages
    for (const [, stats] of minerShares) {
      stats.percentage =
        totalDifficulty > 0n
          ? Number((stats.totalDifficulty * 10000n) / totalDifficulty) / 100
          : 0;
    }

    const timestamps = shares.map((s) => s.createdAt);

    return {
      shares,
      totalDifficulty,
      minerShares,
      uniqueMiners: minerShares.size,
      windowStart: timestamps.length > 0 ? new Date(Math.min(...timestamps.map(d => d.getTime()))) : new Date(),
      windowEnd: timestamps.length > 0 ? new Date(Math.max(...timestamps.map(d => d.getTime()))) : new Date(),
    };
  }

  /**
   * Persist distribution and update balances atomically.
   */
  private async persistDistribution(
    blockHash: string,
    distribution: RewardDistribution
  ): Promise<void> {
    await this.rewardRepo.transaction(async (trx) => {
      // 1. Save distribution record
      const distributionId = await this.rewardRepo.saveDistribution(
        trx,
        blockHash,
        distribution
      );

      // 2. Save individual rewards
      for (const [minerId, amount] of distribution.rewards) {
        await this.rewardRepo.saveMinerReward(trx, distributionId, minerId, amount);

        // 3. Update miner balance (atomic increment)
        await this.minerRepo.incrementBalance(trx, minerId, amount);
      }

      // 4. Mark block as rewarded
      await trx('blocks').where({ hash: blockHash }).update({
        rewards_distributed: true,
        rewards_distributed_at: new Date(),
      });
    });
  }

  /**
   * Record Prometheus metrics.
   */
  private recordMetrics(
    distribution: RewardDistribution,
    durationMs: number
  ): void {
    metrics.rewardDistributionDuration.observe(
      { strategy: distribution.strategyName },
      durationMs / 1000
    );

    metrics.rewardDistributionMiners.observe(
      { strategy: distribution.strategyName },
      distribution.rewards.size
    );

    metrics.rewardDistributionTotal.inc(
      { strategy: distribution.strategyName },
      Number(distribution.totalDistributed)
    );

    metrics.poolFeeCollected.inc(Number(distribution.poolFeeAmount));
  }
}
```

---

## Share Repository

### File: `src/features/rewards/infrastructure/postgres-share.repository.ts`

```typescript
import { Pool, PoolClient } from 'pg';
import { Share } from '../strategies/reward-strategy.interface';
import { Logger } from '@/shared/logger';

const logger = new Logger('ShareRepository');

export interface ShareRepository {
  /**
   * Get last N valid shares before a DAA score.
   */
  getLastNShares(n: number, beforeDaaScore: bigint): Promise<Share[]>;

  /**
   * Get shares in a time range.
   */
  getSharesInRange(from: Date, to: Date): Promise<Share[]>;
}

export class PostgresShareRepository implements ShareRepository {
  constructor(private readonly pool: Pool) {}

  async getLastNShares(n: number, beforeDaaScore: bigint): Promise<Share[]> {
    const startTime = performance.now();

    const result = await this.pool.query<{
      id: string;
      miner_id: string;
      difficulty: number;
      daa_score: string;
      is_valid: boolean;
      created_at: Date;
    }>(
      `
      SELECT id, miner_id, difficulty, daa_score, is_valid, created_at
      FROM shares
      WHERE is_valid = true
        AND daa_score < $1
      ORDER BY daa_score DESC
      LIMIT $2
      `,
      [beforeDaaScore.toString(), n]
    );

    const duration = performance.now() - startTime;
    logger.debug('getLastNShares query completed', {
      n,
      beforeDaaScore: beforeDaaScore.toString(),
      resultCount: result.rows.length,
      durationMs: duration.toFixed(2),
    });

    return result.rows.map((row) => ({
      id: BigInt(row.id),
      minerId: row.miner_id,
      difficulty: row.difficulty,
      daaScore: BigInt(row.daa_score),
      isValid: row.is_valid,
      createdAt: row.created_at,
    }));
  }

  async getSharesInRange(from: Date, to: Date): Promise<Share[]> {
    const result = await this.pool.query<{
      id: string;
      miner_id: string;
      difficulty: number;
      daa_score: string;
      is_valid: boolean;
      created_at: Date;
    }>(
      `
      SELECT id, miner_id, difficulty, daa_score, is_valid, created_at
      FROM shares
      WHERE is_valid = true
        AND created_at >= $1
        AND created_at < $2
      ORDER BY daa_score DESC
      `,
      [from, to]
    );

    return result.rows.map((row) => ({
      id: BigInt(row.id),
      minerId: row.miner_id,
      difficulty: row.difficulty,
      daaScore: BigInt(row.daa_score),
      isValid: row.is_valid,
      createdAt: row.created_at,
    }));
  }
}
```

---

## Edge Cases & Error Handling

### Edge Case Matrix

| Edge Case | PPLNS Behavior | PPS Behavior | Solo Behavior |
|-----------|---------------|--------------|---------------|
| **Empty share window** | Fallback to Solo | Use finder only | Normal |
| **Single miner in window** | 100% to that miner | Normal | Normal |
| **Zero total difficulty** | Fallback to Solo | Error | Normal |
| **BigInt overflow** | Use safe math | Use safe math | N/A |
| **Finder not in window** | Finder excluded | Finder paid for shares | Finder gets all |
| **Duplicate block event** | Skip (idempotent) | Skip | Skip |
| **Database failure** | Retry with backoff | Retry | Retry |

### Safe BigInt Math

```typescript
// src/shared/utils/bigint-math.ts

/**
 * Safe division that returns 0n for division by zero.
 */
export function safeDivide(a: bigint, b: bigint): bigint {
  return b === 0n ? 0n : a / b;
}

/**
 * Calculate percentage with precision.
 * @param part - The part value
 * @param total - The total value
 * @param precision - Decimal precision (default 2)
 * @returns Percentage as number (e.g., 33.33 for 1/3)
 */
export function toPercentage(
  part: bigint,
  total: bigint,
  precision = 2
): number {
  if (total === 0n) return 0;
  const multiplier = 10n ** BigInt(precision + 2);
  return Number((part * multiplier) / total) / 10 ** precision;
}

/**
 * Split amount among recipients with dust handling.
 */
export function splitAmount(
  amount: bigint,
  shares: Map<string, bigint>,
  totalShares: bigint
): { splits: Map<string, bigint>; dust: bigint } {
  const splits = new Map<string, bigint>();
  let distributed = 0n;

  for (const [id, share] of shares) {
    const split = safeDivide(amount * share, totalShares);
    splits.set(id, split);
    distributed += split;
  }

  return {
    splits,
    dust: amount - distributed,
  };
}
```

---

## Metrics & Monitoring

### Prometheus Metrics

```typescript
// Add to src/shared/metrics/index.ts

export const rewardMetrics = {
  // Histogram: distribution calculation time
  rewardDistributionDuration: new Histogram({
    name: 'qaspa_pool_reward_distribution_seconds',
    help: 'Time to calculate and persist reward distribution',
    labelNames: ['strategy'],
    buckets: [0.01, 0.05, 0.1, 0.5, 1, 2, 5],
  }),

  // Histogram: miners in last distribution
  rewardDistributionMiners: new Histogram({
    name: 'qaspa_pool_reward_distribution_miners',
    help: 'Number of miners in reward distribution',
    labelNames: ['strategy'],
    buckets: [1, 5, 10, 50, 100, 500, 1000],
  }),

  // Counter: total rewards distributed (sompi)
  rewardDistributionTotal: new Counter({
    name: 'qaspa_pool_reward_distributed_sompi_total',
    help: 'Total rewards distributed to miners in sompi',
    labelNames: ['strategy'],
  }),

  // Counter: pool fees collected (sompi)
  poolFeeCollected: new Counter({
    name: 'qaspa_pool_fee_collected_sompi_total',
    help: 'Total pool fees collected in sompi',
  }),

  // Counter: distribution errors
  rewardDistributionErrors: new Counter({
    name: 'qaspa_pool_reward_distribution_errors_total',
    help: 'Total reward distribution errors',
    labelNames: ['strategy'],
  }),

  // Gauge: share window size
  shareWindowSize: new Gauge({
    name: 'qaspa_pool_share_window_size',
    help: 'Current share window size for PPLNS',
  }),
};
```

### Grafana Dashboard Queries

```promql
# Distribution latency (p95)
histogram_quantile(0.95,
  rate(qaspa_pool_reward_distribution_seconds_bucket[5m])
)

# Miners per block (avg)
histogram_quantile(0.5,
  rate(qaspa_pool_reward_distribution_miners_bucket[1h])
)

# Reward distribution rate
rate(qaspa_pool_reward_distributed_sompi_total[5m])

# Error rate
rate(qaspa_pool_reward_distribution_errors_total[5m])
```

---

## Unit Tests

### File: `src/features/rewards/strategies/__tests__/pplns.strategy.test.ts`

```typescript
import { PplnsStrategy } from '../pplns.strategy';
import { Share, RewardContext, ShareWindow } from '../reward-strategy.interface';

describe('PplnsStrategy', () => {
  const mockShareRepo = {
    getLastNShares: jest.fn(),
    getSharesInRange: jest.fn(),
  };

  const strategy = new PplnsStrategy(
    { windowSize: 100, minSharesForPplns: 2 },
    mockShareRepo
  );

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('calculateRewards', () => {
    it('should distribute rewards proportionally', async () => {
      // Arrange
      const shares: Share[] = [
        { id: 1n, minerId: 'A', difficulty: 1000, daaScore: 100n, isValid: true, createdAt: new Date() },
        { id: 2n, minerId: 'A', difficulty: 1000, daaScore: 99n, isValid: true, createdAt: new Date() },
        { id: 3n, minerId: 'B', difficulty: 2000, daaScore: 98n, isValid: true, createdAt: new Date() },
      ];
      // A: 2000/4000 = 50%, B: 2000/4000 = 50%

      mockShareRepo.getLastNShares.mockResolvedValue(shares);

      const context: RewardContext = {
        blockHash: 'abc123',
        blockDaaScore: 101n,
        finderId: 'A',
        shares: {
          shares: [],
          totalDifficulty: 4000n,
          minerShares: new Map(),
          uniqueMiners: 2,
          windowStart: new Date(),
          windowEnd: new Date(),
        },
      };

      // Act
      const distribution = await strategy.calculateRewards(
        1_000_000_000n, // 10 QAS
        1, // 1% fee
        context
      );

      // Assert
      expect(distribution.poolFeeAmount).toBe(10_000_000n); // 0.1 QAS

      const distributable = 990_000_000n; // 9.9 QAS
      expect(distribution.rewards.get('A')).toBe(495_000_000n); // ~4.95 QAS
      expect(distribution.rewards.get('B')).toBe(495_000_000n); // ~4.95 QAS
      expect(distribution.totalDistributed).toBe(distributable);
    });

    it('should handle uneven distribution with dust', async () => {
      // 3 miners with equal difficulty, 10 sompi to distribute
      // 10 / 3 = 3 each, with 1 dust
      const shares: Share[] = [
        { id: 1n, minerId: 'A', difficulty: 100, daaScore: 100n, isValid: true, createdAt: new Date() },
        { id: 2n, minerId: 'B', difficulty: 100, daaScore: 99n, isValid: true, createdAt: new Date() },
        { id: 3n, minerId: 'C', difficulty: 100, daaScore: 98n, isValid: true, createdAt: new Date() },
      ];

      mockShareRepo.getLastNShares.mockResolvedValue(shares);

      const context: RewardContext = {
        blockHash: 'abc123',
        blockDaaScore: 101n,
        finderId: 'A',
        shares: {
          shares: [],
          totalDifficulty: 300n,
          minerShares: new Map(),
          uniqueMiners: 3,
          windowStart: new Date(),
          windowEnd: new Date(),
        },
      };

      const distribution = await strategy.calculateRewards(
        10n, // 10 sompi (not divisible by 3)
        0, // No fee
        context
      );

      // Each miner gets 3, dust 1 goes to top miner (all equal, first = A)
      expect(distribution.rewards.get('A')).toBe(4n);
      expect(distribution.rewards.get('B')).toBe(3n);
      expect(distribution.rewards.get('C')).toBe(3n);
      expect(distribution.dustAmount).toBe(1n);
    });

    it('should fallback to solo when shares < minimum', async () => {
      mockShareRepo.getLastNShares.mockResolvedValue([
        { id: 1n, minerId: 'X', difficulty: 100, daaScore: 100n, isValid: true, createdAt: new Date() },
      ]);

      const context: RewardContext = {
        blockHash: 'abc123',
        blockDaaScore: 101n,
        finderId: 'finder123',
        shares: {
          shares: [],
          totalDifficulty: 100n,
          minerShares: new Map(),
          uniqueMiners: 1,
          windowStart: new Date(),
          windowEnd: new Date(),
        },
      };

      const distribution = await strategy.calculateRewards(
        1_000_000_000n,
        1,
        context
      );

      // Fallback to solo - finder gets all
      expect(distribution.rewards.size).toBe(1);
      expect(distribution.rewards.get('finder123')).toBe(990_000_000n);
      expect(distribution.strategyName).toContain('solo_fallback');
    });

    it('should skip invalid shares', async () => {
      const shares: Share[] = [
        { id: 1n, minerId: 'A', difficulty: 1000, daaScore: 100n, isValid: true, createdAt: new Date() },
        { id: 2n, minerId: 'B', difficulty: 1000, daaScore: 99n, isValid: false, createdAt: new Date() }, // Invalid!
        { id: 3n, minerId: 'C', difficulty: 1000, daaScore: 98n, isValid: true, createdAt: new Date() },
      ];

      mockShareRepo.getLastNShares.mockResolvedValue(shares);

      const context: RewardContext = {
        blockHash: 'abc123',
        blockDaaScore: 101n,
        finderId: 'A',
        shares: {
          shares: [],
          totalDifficulty: 2000n,
          minerShares: new Map(),
          uniqueMiners: 2,
          windowStart: new Date(),
          windowEnd: new Date(),
        },
      };

      const distribution = await strategy.calculateRewards(
        1_000_000_000n,
        0,
        context
      );

      // Only A and C should receive rewards
      expect(distribution.rewards.size).toBe(2);
      expect(distribution.rewards.has('B')).toBe(false);
    });
  });

  describe('validateConfig', () => {
    it('should throw on invalid windowSize', () => {
      expect(() => {
        new PplnsStrategy({ windowSize: 0 }, mockShareRepo);
      }).toThrow('windowSize must be >= 1');
    });

    it('should throw on windowSize < minSharesForPplns', () => {
      expect(() => {
        new PplnsStrategy(
          { windowSize: 5, minSharesForPplns: 10 },
          mockShareRepo
        );
      }).toThrow('windowSize must be >= minSharesForPplns');
    });
  });
});
```

### File: `src/features/rewards/strategies/__tests__/strategy.factory.test.ts`

```typescript
import { RewardStrategyFactory, createStrategyFactory } from '../strategy.factory';

describe('RewardStrategyFactory', () => {
  const mockShareRepo = {
    getLastNShares: jest.fn(),
    getSharesInRange: jest.fn(),
  };

  it('should register and return strategies', () => {
    const factory = createStrategyFactory(
      {
        pplns: { windowSize: 1000 },
        pps: { shareValue: 100n },
      },
      mockShareRepo
    );

    expect(factory.getAvailableStrategies()).toEqual(['SOLO', 'PPLNS', 'PPS']);
    expect(factory.getStrategy('PPLNS').name).toBe('PPLNS');
    expect(factory.getStrategy('PPS').name).toBe('PPS');
    expect(factory.getStrategy('SOLO').name).toBe('SOLO');
  });

  it('should throw for unregistered strategy', () => {
    const factory = createStrategyFactory({}, mockShareRepo);

    expect(() => factory.getStrategy('PPS')).toThrow("Strategy 'PPS' not available");
  });

  it('should throw if not initialized', () => {
    const factory = new RewardStrategyFactory({}, mockShareRepo);

    expect(() => factory.getStrategy('SOLO')).toThrow('not initialized');
  });
});
```

---

## Checklist

### Day 1: Interfaces & Solo
- [ ] Create directory structure
- [ ] Implement `reward-strategy.interface.ts`
- [ ] Implement error types
- [ ] Implement `SoloStrategy`
- [ ] Unit tests for Solo

### Day 2: PPLNS Strategy
- [ ] Implement `PplnsStrategy`
- [ ] Implement share aggregation
- [ ] Implement dust handling
- [ ] Unit tests for PPLNS

### Day 3: PPS & Factory
- [ ] Implement `PpsStrategy`
- [ ] Implement `RewardStrategyFactory`
- [ ] Implement `ShareRepository`
- [ ] Unit tests for PPS and factory

### Day 4: Reward Service
- [ ] Implement `RewardService`
- [ ] Implement `RewardRepository`
- [ ] Add event handlers
- [ ] Add metrics
- [ ] Integration tests

---

## Next Phase

[Phase 4: Integration](./04-integration.md) — Wire all modules together.
