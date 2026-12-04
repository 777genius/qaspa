/**
 * RewardDistribution Entity (Aggregate Root)
 *
 * Represents a complete reward distribution for a block.
 * Contains all miner rewards and metadata.
 */

import { MinerReward } from './miner-reward.entity';

export interface RewardDistributionProps {
  id?: bigint;
  blockHash: string;
  blockId?: number | null;
  strategyName: string;
  blockReward: bigint;
  poolFeeAmount: bigint;
  totalDistributed: bigint;
  dustAmount?: bigint;
  minerCount: number;
  shareCount?: number | null;
  windowDifficulty?: bigint | null;
  calculationTimeMs?: number | null;
  metadata?: Record<string, unknown> | null;
  createdAt?: Date;
  minerRewards?: MinerReward[];
}

export class RewardDistribution {
  readonly id?: bigint;
  readonly blockHash: string;
  readonly blockId: number | null;
  readonly strategyName: string;
  readonly blockReward: bigint;
  readonly poolFeeAmount: bigint;
  readonly totalDistributed: bigint;
  readonly dustAmount: bigint;
  readonly minerCount: number;
  readonly shareCount: number | null;
  readonly windowDifficulty: bigint | null;
  readonly calculationTimeMs: number | null;
  readonly metadata: Record<string, unknown> | null;
  readonly createdAt: Date;
  private readonly minerRewards: MinerReward[];

  constructor(props: RewardDistributionProps) {
    this.id = props.id;
    this.blockHash = props.blockHash;
    this.blockId = props.blockId ?? null;
    this.strategyName = props.strategyName;
    this.blockReward = props.blockReward;
    this.poolFeeAmount = props.poolFeeAmount;
    this.totalDistributed = props.totalDistributed;
    this.dustAmount = props.dustAmount ?? 0n;
    this.minerCount = props.minerCount;
    this.shareCount = props.shareCount ?? null;
    this.windowDifficulty = props.windowDifficulty ?? null;
    this.calculationTimeMs = props.calculationTimeMs ?? null;
    this.metadata = props.metadata ?? null;
    this.createdAt = props.createdAt ?? new Date();
    this.minerRewards = props.minerRewards ?? [];
  }

  /**
   * Create distribution from reward calculation result
   */
  static create(
    blockHash: string,
    blockId: number | null,
    blockReward: bigint,
    strategyName: string,
    rewards: Map<string, bigint>,
    poolFeeAmount: bigint,
    options?: {
      shareCount?: number;
      windowDifficulty?: bigint;
      calculationTimeMs?: number;
      minerStats?: Map<string, { shareCount: number; totalDifficulty: bigint }>;
    }
  ): RewardDistribution {
    const minerRewards: MinerReward[] = [];
    let totalDistributed = 0n;
    const distributionId = 0n; // Will be set when saved

    for (const [minerId, amount] of rewards) {
      if (amount <= 0n) continue;

      const stats = options?.minerStats?.get(minerId);
      const totalDifficulty = options?.windowDifficulty ?? 0n;
      const percentage = totalDifficulty > 0n && stats
        ? Number((stats.totalDifficulty * 10000n) / totalDifficulty) / 100
        : null;

      minerRewards.push(
        new MinerReward({
          distributionId,
          minerId,
          amount,
          shareCount: stats?.shareCount ?? null,
          shareDifficulty: stats?.totalDifficulty ?? null,
          sharePercentage: percentage,
        })
      );
      totalDistributed += amount;
    }

    const dustAmount = blockReward - poolFeeAmount - totalDistributed;

    return new RewardDistribution({
      blockHash,
      blockId,
      strategyName,
      blockReward,
      poolFeeAmount,
      totalDistributed,
      dustAmount: dustAmount > 0n ? dustAmount : 0n,
      minerCount: minerRewards.length,
      shareCount: options?.shareCount,
      windowDifficulty: options?.windowDifficulty,
      calculationTimeMs: options?.calculationTimeMs,
      minerRewards,
    });
  }

  // Getters
  getMinerRewards(): readonly MinerReward[] {
    return this.minerRewards;
  }

  getDistributableAmount(): bigint {
    return this.blockReward - this.poolFeeAmount;
  }

  /**
   * Get reward for specific miner
   */
  getMinerReward(minerId: string): MinerReward | undefined {
    return this.minerRewards.find((r) => r.minerId === minerId);
  }

  /**
   * Check if distribution is PPLNS
   */
  isPplns(): boolean {
    return this.strategyName === 'PPLNS';
  }

  /**
   * Check if distribution is SOLO
   */
  isSolo(): boolean {
    return this.strategyName === 'SOLO';
  }
}
