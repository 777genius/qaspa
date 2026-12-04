/**
 * Payout Retry Job
 *
 * Scheduled job that periodically retries failed payouts.
 */

import { ScheduledJob } from '../../../core';
import type { PayoutRetryService, RetryResult } from '../domain';
import logger from '../../../utils/logger';

export interface PayoutRetryJobConfig {
  /**
   * Job execution interval in milliseconds
   * Default: 5 minutes
   */
  intervalMs: number;
}

const DEFAULT_CONFIG: PayoutRetryJobConfig = {
  intervalMs: 300_000, // 5 minutes
};

export class PayoutRetryJob extends ScheduledJob {
  readonly jobName = 'PayoutRetryJob';
  readonly intervalMs: number;

  private lastResult: RetryResult | null = null;

  constructor(
    private readonly retryService: PayoutRetryService,
    config?: Partial<PayoutRetryJobConfig>
  ) {
    super();
    const mergedConfig = { ...DEFAULT_CONFIG, ...config };
    this.intervalMs = mergedConfig.intervalMs;
  }

  /**
   * Execute retry check
   */
  protected async execute(): Promise<void> {
    logger.debug('Running payout retry check');

    const result = await this.retryService.retryFailedPayouts();
    this.lastResult = result;

    // Log results
    if (result.retriedCount > 0) {
      logger.info(
        `Payout retry: ${String(result.retriedCount)}/${String(result.totalFailed)} payouts reset for retry`
      );
    }

    if (result.skippedPermanent > 0) {
      logger.debug(
        `Payout retry: ${String(result.skippedPermanent)} payouts skipped (permanent error)`
      );
    }

    if (result.skippedTooSoon > 0) {
      logger.debug(
        `Payout retry: ${String(result.skippedTooSoon)} payouts skipped (not ready for retry)`
      );
    }
  }

  /**
   * Get last execution result
   */
  getLastResult(): RetryResult | null {
    return this.lastResult;
  }
}
