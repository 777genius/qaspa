/**
 * Payout Retried Event Handler
 *
 * Logs payout retry attempts.
 */

import type { IEventHandler } from '../../../../core';
import type { PayoutRetriedEvent } from '../../domain';
import logger from '../../../../utils/logger';

export class OnPayoutRetriedHandler implements IEventHandler<PayoutRetriedEvent> {
  handle(event: PayoutRetriedEvent): Promise<void> {
    logger.info(
      `Payout ${String(event.payoutId)} scheduled for retry #${String(event.retryCount)} ` +
      `(miner: ${event.minerId}, amount: ${event.amount.toString()})`
    );

    return Promise.resolve();
  }
}
