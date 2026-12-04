/**
 * Miner Entity
 *
 * Represents a pool miner with balance, earnings tracking,
 * and optional stealth address support.
 */

import { StealthAddressVO } from '../value-objects';

export interface MinerProps {
  id?: number;
  minerId: string;
  workerName?: string | null;
  balance: bigint;
  totalPaid: bigint;
  totalEarned: bigint;
  isStealth: boolean;
  stealthAddress?: StealthAddressVO | null;
  payoutAddress?: string | null;
  firstSeenAt: Date;
  lastShareAt?: Date | null;
  lastRewardAt?: Date | null;
}

export class Miner {
  readonly id?: number;
  private readonly minerId: string;
  private workerName: string | null;
  private balance: bigint;
  private totalPaid: bigint;
  private totalEarned: bigint;
  private isStealth: boolean;
  private stealthAddress: StealthAddressVO | null;
  private payoutAddress: string | null;
  private readonly firstSeenAt: Date;
  private lastShareAt: Date | null;
  private lastRewardAt: Date | null;

  constructor(props: MinerProps) {
    this.id = props.id;
    this.minerId = props.minerId;
    this.workerName = props.workerName ?? null;
    this.balance = props.balance;
    this.totalPaid = props.totalPaid;
    this.totalEarned = props.totalEarned;
    this.isStealth = props.isStealth;
    this.stealthAddress = props.stealthAddress ?? null;
    this.payoutAddress = props.payoutAddress ?? null;
    this.firstSeenAt = props.firstSeenAt;
    this.lastShareAt = props.lastShareAt ?? null;
    this.lastRewardAt = props.lastRewardAt ?? null;
  }

  /**
   * Create new miner with default values
   */
  static create(minerId: string, workerName?: string): Miner {
    return new Miner({
      minerId,
      workerName,
      balance: 0n,
      totalPaid: 0n,
      totalEarned: 0n,
      isStealth: false,
      payoutAddress: minerId, // Default payout address for non-stealth miners (chk_address constraint)
      firstSeenAt: new Date(),
    });
  }

  /**
   * Create stealth miner
   */
  static createStealth(
    minerId: string,
    stealthAddress: StealthAddressVO,
    workerName?: string
  ): Miner {
    return new Miner({
      minerId,
      workerName,
      balance: 0n,
      totalPaid: 0n,
      totalEarned: 0n,
      isStealth: true,
      stealthAddress,
      firstSeenAt: new Date(),
    });
  }

  // ==========================================================================
  // Getters
  // ==========================================================================

  getMinerId(): string {
    return this.minerId;
  }

  getWorkerName(): string | null {
    return this.workerName;
  }

  getBalance(): bigint {
    return this.balance;
  }

  getTotalPaid(): bigint {
    return this.totalPaid;
  }

  getTotalEarned(): bigint {
    return this.totalEarned;
  }

  getIsStealth(): boolean {
    return this.isStealth;
  }

  getStealthAddress(): StealthAddressVO | null {
    return this.stealthAddress;
  }

  getPayoutAddress(): string | null {
    return this.payoutAddress;
  }

  getFirstSeenAt(): Date {
    return this.firstSeenAt;
  }

  getLastShareAt(): Date | null {
    return this.lastShareAt;
  }

  getLastRewardAt(): Date | null {
    return this.lastRewardAt;
  }

  // ==========================================================================
  // Domain Methods
  // ==========================================================================

  /**
   * Add reward to balance and total earned
   */
  addReward(amount: bigint): void {
    if (amount <= 0n) {
      throw new Error('Reward amount must be positive');
    }
    this.balance += amount;
    this.totalEarned += amount;
    this.lastRewardAt = new Date();
  }

  /**
   * Deduct payout from balance
   */
  deductPayout(amount: bigint): void {
    if (amount <= 0n) {
      throw new Error('Payout amount must be positive');
    }
    if (amount > this.balance) {
      throw new Error(
        `Insufficient balance: ${String(this.balance)}, requested: ${String(amount)}`
      );
    }
    this.balance -= amount;
    this.totalPaid += amount;
  }

  /**
   * Record share submission
   */
  recordShare(workerName?: string): void {
    this.lastShareAt = new Date();
    if (workerName) {
      this.workerName = workerName;
    }
  }

  /**
   * Set payout address (for regular miners)
   */
  setPayoutAddress(address: string): void {
    if (this.isStealth) {
      throw new Error('Cannot set payout address for stealth miner');
    }
    this.payoutAddress = address;
  }

  /**
   * Enable stealth mode with stealth address
   */
  enableStealth(stealthAddress: StealthAddressVO): void {
    this.isStealth = true;
    this.stealthAddress = stealthAddress;
    this.payoutAddress = null;
  }

  /**
   * Disable stealth mode (requires setting regular payout address)
   */
  disableStealth(payoutAddress: string): void {
    this.isStealth = false;
    this.stealthAddress = null;
    this.payoutAddress = payoutAddress;
  }

  /**
   * Check if miner has sufficient balance for payout
   */
  hasMinimumBalance(threshold: bigint): boolean {
    return this.balance >= threshold;
  }

  /**
   * Check if miner is active (had share in last N minutes)
   */
  isActive(thresholdMinutes: number = 30): boolean {
    if (!this.lastShareAt) return false;

    const now = Date.now();
    const lastShare = this.lastShareAt.getTime();
    const thresholdMs = thresholdMinutes * 60 * 1000;

    return now - lastShare < thresholdMs;
  }

  /**
   * Get effective payout address (null for stealth miners)
   */
  getEffectivePayoutAddress(): string | null {
    if (this.isStealth) {
      return null;
    }
    return this.payoutAddress ?? this.minerId;
  }
}
