/**
 * Block Rejected Event Handler
 *
 * Logs rejected blocks and updates metrics.
 */

import type { IEventHandler } from '../../../../core';
import type { BlockRejectedEvent } from '../../domain';
import logger from '../../../../utils/logger';
import { poolMetrics } from '../../../../monitoring/metrics';

export class OnBlockRejectedHandler implements IEventHandler<BlockRejectedEvent> {
  handle(event: BlockRejectedEvent): Promise<void> {
    logger.warn(
      `Block ${String(event.blockId)} (${event.blockHash}) rejected: ${event.reason} ` +
      `(miner: ${event.minerId})`
    );

    // Increment rejected blocks counter
    poolMetrics.blocksRejected.inc();

    return Promise.resolve();
  }
}
