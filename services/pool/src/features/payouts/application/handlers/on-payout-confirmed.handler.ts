/**
 * Payout Confirmed Event Handler
 *
 * Logs successful payout confirmations.
 */

import type { IEventHandler } from '../../../../core';
import type { PayoutConfirmedEvent } from '../../domain';
import logger from '../../../../utils/logger';

export class OnPayoutConfirmedHandler implements IEventHandler<PayoutConfirmedEvent> {
  handle(event: PayoutConfirmedEvent): Promise<void> {
    logger.info(
      `Payout ${String(event.payoutId)} confirmed ` +
      `(miner: ${event.minerId}, amount: ${event.amount.toString()}, tx: ${event.transactionId})`
    );

    return Promise.resolve();
  }
}
