/**
 * Block Confirmed Event
 *
 * Emitted when a block is confirmed on chain.
 * Triggers miner balance crediting.
 */

import { BaseDomainEvent } from '../../../../core';

export class BlockConfirmedEvent extends BaseDomainEvent {
  readonly eventName = 'block.confirmed';

  constructor(
    readonly blockId: number,
    readonly blockHash: string,
    readonly minerId: string,
    readonly rewardAmount: bigint,
    readonly feeAmount: bigint,
    readonly daaScore: bigint = 0n
  ) {
    super();
  }

  /**
   * Net reward after pool fee
   */
  get netReward(): bigint {
    return this.rewardAmount - this.feeAmount;
  }
}
