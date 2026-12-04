/**
 * Block Entity (Aggregate Root)
 *
 * Represents a block found by the pool.
 * Encapsulates confirmation logic and emits domain events.
 */

import { AggregateRoot } from '../../../../core';
import { BlockStatusVO } from '../value-objects';
import { BlockConfirmedEvent, BlockOrphanedEvent, BlockRejectedEvent } from '../events';

export interface BlockProps {
  id: number;
  blockHash: string;
  daaScore: bigint;
  blueScore: bigint | null;
  minerId: string;
  workerName: string | null;
  rewardAmount: bigint;
  feeAmount: bigint;
  status: BlockStatusVO;
  confirmationCount: number;
  maturityDaaScore: bigint | null;
  foundAt: Date;
  confirmedAt: Date | null;
  errorMessage: string | null;
}

export class Block extends AggregateRoot<number> {
  private readonly blockHash: string;
  private readonly daaScore: bigint;
  private readonly blueScore: bigint | null;
  private readonly minerId: string;
  private readonly workerName: string | null;
  private readonly rewardAmount: bigint;
  private readonly feeAmount: bigint;
  private status: BlockStatusVO;
  private confirmationCount: number;
  private maturityDaaScore: bigint | null;
  private readonly foundAt: Date;
  private confirmedAt: Date | null;
  private errorMessage: string | null;

  constructor(props: BlockProps) {
    super(props.id);
    this.blockHash = props.blockHash;
    this.daaScore = props.daaScore;
    this.blueScore = props.blueScore;
    this.minerId = props.minerId;
    this.workerName = props.workerName;
    this.rewardAmount = props.rewardAmount;
    this.feeAmount = props.feeAmount;
    this.status = props.status;
    this.confirmationCount = props.confirmationCount;
    this.maturityDaaScore = props.maturityDaaScore;
    this.foundAt = props.foundAt;
    this.confirmedAt = props.confirmedAt;
    this.errorMessage = props.errorMessage;
  }

  // ==========================================================================
  // GETTERS
  // ==========================================================================

  getBlockHash(): string {
    return this.blockHash;
  }

  getDaaScore(): bigint {
    return this.daaScore;
  }

  getBlueScore(): bigint | null {
    return this.blueScore;
  }

  getMinerId(): string {
    return this.minerId;
  }

  getWorkerName(): string | null {
    return this.workerName;
  }

  getRewardAmount(): bigint {
    return this.rewardAmount;
  }

  getFeeAmount(): bigint {
    return this.feeAmount;
  }

  getNetReward(): bigint {
    return this.rewardAmount - this.feeAmount;
  }

  getStatus(): BlockStatusVO {
    return this.status;
  }

  getStatusString(): string {
    return this.status.toString();
  }

  getConfirmationCount(): number {
    return this.confirmationCount;
  }

  getMaturityDaaScore(): bigint | null {
    return this.maturityDaaScore;
  }

  getFoundAt(): Date {
    return this.foundAt;
  }

  getConfirmedAt(): Date | null {
    return this.confirmedAt;
  }

  getErrorMessage(): string | null {
    return this.errorMessage;
  }

  // ==========================================================================
  // DOMAIN LOGIC
  // ==========================================================================

  /**
   * Check if block is ready for confirmation based on DAA score
   */
  isReadyForConfirmation(currentDaaScore: bigint): boolean {
    if (!this.status.isPending()) {
      return false;
    }

    if (!this.maturityDaaScore) {
      return false;
    }

    return currentDaaScore >= this.maturityDaaScore;
  }

  /**
   * Set maturity DAA score (confirmations needed)
   */
  setMaturityDaaScore(confirmationsNeeded: number): void {
    if (confirmationsNeeded <= 0) {
      throw new Error('confirmationsNeeded must be a positive number');
    }
    this.maturityDaaScore = this.daaScore + BigInt(confirmationsNeeded);
  }

  /**
   * Update confirmation count based on current DAA score
   */
  updateConfirmations(currentDaaScore: bigint): void {
    if (currentDaaScore > this.daaScore) {
      const diff = currentDaaScore - this.daaScore;
      this.confirmationCount =
        diff > BigInt(Number.MAX_SAFE_INTEGER)
          ? Number.MAX_SAFE_INTEGER
          : Number(diff);
    }
  }

  /**
   * Confirm the block (miner receives reward)
   */
  confirm(): void {
    if (!this.status.isPending()) {
      throw new Error(`Cannot confirm block: status is ${this.status.toString()}`);
    }

    this.status = BlockStatusVO.confirmed();
    this.confirmedAt = new Date();
    this.errorMessage = null;

    this.addDomainEvent(
      new BlockConfirmedEvent(
        this.id,
        this.blockHash,
        this.minerId,
        this.rewardAmount,
        this.feeAmount,
        this.daaScore
      )
    );
  }

  /**
   * Mark block as orphaned (not in selected chain)
   */
  orphan(reason: string): void {
    if (!this.status.isPending()) {
      throw new Error(`Cannot orphan block: status is ${this.status.toString()}`);
    }

    this.status = BlockStatusVO.orphaned();
    this.errorMessage = reason;

    this.addDomainEvent(
      new BlockOrphanedEvent(
        this.id,
        this.blockHash,
        this.minerId,
        reason
      )
    );
  }

  /**
   * Mark block as rejected
   */
  reject(reason: string): void {
    if (!this.status.isPending()) {
      throw new Error(`Cannot reject block: status is ${this.status.toString()}`);
    }

    this.status = BlockStatusVO.rejected();
    this.errorMessage = reason;

    this.addDomainEvent(
      new BlockRejectedEvent(
        this.id,
        this.blockHash,
        this.minerId,
        reason
      )
    );
  }

  // ==========================================================================
  // SERIALIZATION
  // ==========================================================================

  toJSON(): Record<string, unknown> {
    return {
      id: this.id,
      blockHash: this.blockHash,
      daaScore: this.daaScore.toString(),
      blueScore: this.blueScore?.toString() ?? null,
      minerId: this.minerId,
      workerName: this.workerName,
      rewardAmount: this.rewardAmount.toString(),
      feeAmount: this.feeAmount.toString(),
      netReward: this.getNetReward().toString(),
      status: this.status.toString(),
      confirmationCount: this.confirmationCount,
      maturityDaaScore: this.maturityDaaScore?.toString() ?? null,
      foundAt: this.foundAt.toISOString(),
      confirmedAt: this.confirmedAt?.toISOString() ?? null,
      errorMessage: this.errorMessage,
    };
  }
}
