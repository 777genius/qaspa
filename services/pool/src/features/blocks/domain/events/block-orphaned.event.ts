/**
 * Block Orphaned Event
 *
 * Emitted when a block is orphaned (not in selected chain).
 */

import { BaseDomainEvent } from '../../../../core';

export class BlockOrphanedEvent extends BaseDomainEvent {
  readonly eventName = 'block.orphaned';

  constructor(
    readonly blockId: number,
    readonly blockHash: string,
    readonly minerId: string,
    readonly reason: string
  ) {
    super();
  }
}
