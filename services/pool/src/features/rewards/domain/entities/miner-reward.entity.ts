/**
 * MinerReward Entity
 *
 * Represents a single miner's reward from a block distribution.
 */

// Prisma Decimal is represented as an object with toNumber() method
type DecimalLike = { toNumber(): number } | number | null;

export interface MinerRewardProps {
  id?: bigint;
  distributionId: bigint;
  minerId: string;
  amount: bigint;
  shareCount?: number | null;
  shareDifficulty?: bigint | null;
  sharePercentage?: DecimalLike;
  createdAt?: Date;
}

export class MinerReward {
  readonly id?: bigint;
  readonly distributionId: bigint;
  readonly minerId: string;
  readonly amount: bigint;
  readonly shareCount: number | null;
  readonly shareDifficulty: bigint | null;
  readonly sharePercentage: number | null;
  readonly createdAt: Date;

  constructor(props: MinerRewardProps) {
    this.id = props.id;
    this.distributionId = props.distributionId;
    this.minerId = props.minerId;
    this.amount = props.amount;
    this.shareCount = props.shareCount ?? null;
    this.shareDifficulty = props.shareDifficulty ?? null;
    this.sharePercentage = this.parsePercentage(props.sharePercentage);
    this.createdAt = props.createdAt ?? new Date();
  }

  private parsePercentage(value: DecimalLike | undefined): number | null {
    if (value === null || value === undefined) return null;
    if (typeof value === 'number') return value;
    // Prisma Decimal (has toNumber method)
    return value.toNumber();
  }

  /**
   * Get formatted percentage string
   */
  getFormattedPercentage(): string {
    if (this.sharePercentage === null) return '0%';
    return `${this.sharePercentage.toFixed(2)}%`;
  }
}
