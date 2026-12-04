/**
 * Payout Confirmed Event
 *
 * Emitted when a payout transaction is confirmed on the blockchain.
 */

import { BaseDomainEvent } from '../../../../core';

export class PayoutConfirmedEvent extends BaseDomainEvent {
  readonly eventName = 'payout.confirmed';

  constructor(
    readonly payoutId: number,
    readonly minerId: string,
    readonly amount: bigint,
    readonly transactionId: string
  ) {
    super();
  }
}
