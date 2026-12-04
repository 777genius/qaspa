/**
 * Payout Retry Service
 *
 * Domain service for retrying failed payouts.
 */

import type { IPayoutRepository } from '../repositories';
import type { IEventEmitter } from '../../../../core';
import { RetryPolicy, type RetryPolicyConfig } from '../value-objects';
import { getErrorMessage } from '../../../../utils/errors';
import logger from '../../../../utils/logger';

export interface RetryResult {
  retriedCount: number;
  totalFailed: number;
  skippedPermanent: number;
  skippedTooSoon: number;
}

export interface PayoutRetryConfig extends RetryPolicyConfig {
  /**
   * Maximum payouts to process per run
   */
  batchSize: number;
}

const DEFAULT_CONFIG: PayoutRetryConfig = {
  maxRetries: 5,
  baseDelayMs: 60_000,
  maxDelayMs: 3_600_000,
  batchSize: 50,
};

export class PayoutRetryService {
  private readonly retryPolicy: RetryPolicy;
  private readonly batchSize: number;

  constructor(
    private readonly payoutRepo: IPayoutRepository,
    private readonly eventEmitter: IEventEmitter,
    config?: Partial<PayoutRetryConfig>
  ) {
    const merged = { ...DEFAULT_CONFIG, ...config };
    this.retryPolicy = new RetryPolicy(merged);
    this.batchSize = merged.batchSize;
  }

  /**
   * Process failed payouts and reset eligible ones for retry
   */
  async retryFailedPayouts(): Promise<RetryResult> {
    const result: RetryResult = {
      retriedCount: 0,
      totalFailed: 0,
      skippedPermanent: 0,
      skippedTooSoon: 0,
    };

    try {
      // Get failed payouts
      const failedPayouts = await this.payoutRepo.findFailedForRetry(
        this.retryPolicy.getMaxRetries(),
        this.batchSize
      );

      result.totalFailed = failedPayouts.length;

      if (failedPayouts.length === 0) {
        return result;
      }

      logger.debug(`Processing ${String(failedPayouts.length)} failed payouts for retry`);

      for (const payout of failedPayouts) {
        // Check for permanent errors
        if (payout.hasPermanentError()) {
          result.skippedPermanent++;
          continue;
        }

        // Check if ready for retry (timing)
        if (!payout.canRetry(this.retryPolicy)) {
          result.skippedTooSoon++;
          continue;
        }

        // Reset for retry
        payout.resetForRetry();
        await this.payoutRepo.save(payout);

        // Emit domain events (wrapped in try-catch to prevent one failure from stopping all retries)
        const events = payout.pullDomainEvents();
        try {
          await this.eventEmitter.emitAll(events);
        } catch (eventError) {
          const errMsg = eventError instanceof Error ? eventError.message : String(eventError);
          logger.error(`Failed to emit events for payout ${String(payout.id)}: ${errMsg}`);
          // Continue processing - data is already saved
        }

        result.retriedCount++;

        logger.info(
          `Payout reset for retry (id: ${String(payout.id)}, miner: ${payout.getMinerId()}, amount: ${payout.getAmount().toString()}, attempt: ${String(payout.getRetryCount() + 1)})`
        );
      }
    } catch (error) {
      const errMsg = getErrorMessage(error);
      logger.error(`Payout retry service error: ${errMsg}`);
      throw error;
    }

    return result;
  }

  /**
   * Get stats about failed payouts
   */
  async getStats(): Promise<{
    totalFailed: number;
    retryable: number;
  }> {
    const [totalFailed, retryable] = await Promise.all([
      this.payoutRepo.countFailed(),
      this.payoutRepo.countRetryable(this.retryPolicy.getMaxRetries()),
    ]);

    return { totalFailed, retryable };
  }

  /**
   * Get retry policy configuration
   */
  getRetryPolicy(): RetryPolicy {
    return this.retryPolicy;
  }
}
