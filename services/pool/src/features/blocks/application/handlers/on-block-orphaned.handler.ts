/**
 * Block Orphaned Event Handler
 *
 * Logs and tracks orphaned blocks.
 */

import type { IEventHandler } from '../../../../core';
import type { BlockOrphanedEvent } from '../../domain';
import { poolMetrics } from '../../../../monitoring/metrics';
import logger from '../../../../utils/logger';

export class OnBlockOrphanedHandler implements IEventHandler<BlockOrphanedEvent> {
  handle(event: BlockOrphanedEvent): Promise<void> {
    logger.warn(
      `Block ${String(event.blockId)} (${event.blockHash}) orphaned: ${event.reason} ` +
      `(miner: ${event.minerId})`
    );

    // Increment orphaned blocks counter
    poolMetrics.blocksOrphaned.inc();

    return Promise.resolve();
  }
}
