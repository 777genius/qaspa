/**
 * Payout Entity (Aggregate Root)
 *
 * Represents a payout to a miner.
 * Encapsulates retry logic and emits domain events.
 */

import { AggregateRoot } from '../../../../core';
import { PayoutStatusVO, RetryPolicy, isPermanentError } from '../value-objects';
import { PayoutRetriedEvent, PayoutConfirmedEvent } from '../events';

export interface PayoutProps {
  id: number;
  minerId: string;
  workerName: string | null;
  amount: bigint;
  status: PayoutStatusVO;
  errorMessage: string | null;
  retryCount: number;
  transactionId: string | null;
  createdAt: Date;
  updatedAt: Date;
  confirmedAt: Date | null;
}

export abstract class Payout extends AggregateRoot<number> {
  protected readonly minerId: string;
  protected readonly workerName: string | null;
  protected readonly amount: bigint;
  protected status: PayoutStatusVO;
  protected errorMessage: string | null;
  protected retryCount: number;
  protected transactionId: string | null;
  protected readonly createdAt: Date;
  protected updatedAt: Date;
  protected confirmedAt: Date | null;

  constructor(props: PayoutProps) {
    super(props.id);
    this.minerId = props.minerId;
    this.workerName = props.workerName;
    this.amount = props.amount;
    this.status = props.status;
    this.errorMessage = props.errorMessage;
    this.retryCount = props.retryCount;
    this.transactionId = props.transactionId;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;
    this.confirmedAt = props.confirmedAt;
  }

  // ==========================================================================
  // GETTERS
  // ==========================================================================

  getMinerId(): string {
    return this.minerId;
  }

  getWorkerName(): string | null {
    return this.workerName;
  }

  getAmount(): bigint {
    return this.amount;
  }

  getStatus(): PayoutStatusVO {
    return this.status;
  }

  getStatusString(): string {
    return this.status.toString();
  }

  getErrorMessage(): string | null {
    return this.errorMessage;
  }

  getRetryCount(): number {
    return this.retryCount;
  }

  getTransactionId(): string | null {
    return this.transactionId;
  }

  getCreatedAt(): Date {
    return this.createdAt;
  }

  getUpdatedAt(): Date {
    return this.updatedAt;
  }

  getConfirmedAt(): Date | null {
    return this.confirmedAt;
  }

  // ==========================================================================
  // DOMAIN LOGIC
  // ==========================================================================

  /**
   * Check if payout can be retried
   */
  canRetry(policy: RetryPolicy): boolean {
    // Must be in failed status
    if (!this.status.isFailed()) {
      return false;
    }

    // Check max retries
    if (!policy.canRetry(this.retryCount)) {
      return false;
    }

    // Check for permanent errors
    if (isPermanentError(this.errorMessage)) {
      return false;
    }

    // Check timing
    return policy.shouldRetryNow(this.retryCount, this.updatedAt);
  }

  /**
   * Check if error is permanent (should not retry)
   */
  hasPermanentError(): boolean {
    return isPermanentError(this.errorMessage);
  }

  /**
   * Reset payout for retry
   * Note: retryCount was already incremented in markFailed()
   */
  resetForRetry(): void {
    if (!this.status.isFailed()) {
      throw new Error(`Cannot retry payout: status is ${this.status.toString()}`);
    }

    this.status = PayoutStatusVO.pending();
    this.errorMessage = null;
    this.updatedAt = new Date();

    this.addDomainEvent(
      new PayoutRetriedEvent(
        this.id,
        this.minerId,
        this.amount,
        this.retryCount
      )
    );
  }

  /**
   * Mark payout as failed
   */
  markFailed(error: string): void {
    this.status = PayoutStatusVO.failed();
    this.errorMessage = error;
    this.retryCount++;
    this.updatedAt = new Date();
  }

  /**
   * Mark payout as broadcasting
   */
  markBroadcasting(transactionId: string): void {
    this.status = PayoutStatusVO.broadcasting();
    this.transactionId = transactionId;
    this.updatedAt = new Date();
  }

  /**
   * Mark payout as confirmed
   */
  markConfirmed(): void {
    this.status = PayoutStatusVO.confirmed();
    this.confirmedAt = new Date();
    this.updatedAt = new Date();

    this.addDomainEvent(
      new PayoutConfirmedEvent(
        this.id,
        this.minerId,
        this.amount,
        this.transactionId ?? ''
      )
    );
  }

  /**
   * Time until next retry is allowed
   */
  getTimeUntilRetry(policy: RetryPolicy): number {
    if (!this.status.isFailed()) {
      return 0;
    }

    const delay = policy.calculateDelay(this.retryCount);
    const nextRetryTime = this.updatedAt.getTime() + delay;
    return Math.max(0, nextRetryTime - Date.now());
  }
}
