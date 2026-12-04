/**
 * Block Confirmed Event Handler
 *
 * Credits miner balance when a block is confirmed.
 */

import type { IEventHandler } from '../../../../core';
import type { BlockConfirmedEvent } from '../../domain';
import { updateMinerBalance } from '../../../../stealth/repository';
import { getErrorMessage } from '../../../../utils/errors';
import logger from '../../../../utils/logger';

export class OnBlockConfirmedHandler implements IEventHandler<BlockConfirmedEvent> {
  async handle(event: BlockConfirmedEvent): Promise<void> {
    logger.info(
      `Crediting miner ${event.minerId} for confirmed block (amount: ${event.netReward.toString()})`
    );

    try {
      await updateMinerBalance(
        event.minerId,
        event.netReward,
        event.netReward // Also increment total_earned
      );

      logger.debug(
        `Miner ${event.minerId} balance updated (+${event.netReward.toString()})`
      );
    } catch (error) {
      const errMsg = getErrorMessage(error);
      logger.error(
        `Failed to update balance for miner ${event.minerId}: ${errMsg}. ` +
        `Block reward ${event.netReward.toString()} was NOT credited!`
      );
      // Re-throw to signal failure to the event emitter
      throw error;
    }
  }
}
