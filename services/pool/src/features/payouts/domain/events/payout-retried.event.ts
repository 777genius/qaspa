/**
 * Payout Retried Event
 *
 * Emitted when a failed payout is reset for retry.
 */

import { BaseDomainEvent } from '../../../../core';

export class PayoutRetriedEvent extends BaseDomainEvent {
  readonly eventName = 'payout.retried';

  constructor(
    readonly payoutId: number,
    readonly minerId: string,
    readonly amount: bigint,
    readonly retryCount: number
  ) {
    super();
  }
}
