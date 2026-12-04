/**
 * Block Rejected Event
 *
 * Emitted when a block is rejected by the network.
 */

import { BaseDomainEvent } from '../../../../core';

export class BlockRejectedEvent extends BaseDomainEvent {
  readonly eventName = 'block.rejected';

  constructor(
    readonly blockId: number,
    readonly blockHash: string,
    readonly minerId: string,
    readonly reason: string
  ) {
    super();
  }
}
