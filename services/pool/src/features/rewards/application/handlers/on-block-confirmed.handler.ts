/**
 * Block Confirmed Event Handler (Rewards)
 *
 * Triggers reward distribution when a block is confirmed.
 * Replaces the simple solo-reward handler with strategy-based distribution.
 */

import type { IEventHandler } from '../../../../core';
import type { BlockConfirmedEvent } from '../../../blocks/domain';
import type { RewardService } from '../reward.service';
import logger from '../../../../utils/logger';

export class OnBlockConfirmedRewardHandler implements IEventHandler<BlockConfirmedEvent> {
  constructor(private readonly rewardService: RewardService) {}

  async handle(event: BlockConfirmedEvent): Promise<void> {
    logger.info(
      `Distributing rewards for confirmed block (hash: ${event.blockHash}, finder: ${event.minerId}, daaScore: ${event.daaScore.toString()})`
    );

    const result = await this.rewardService.processBlockReward({
      blockId: event.blockId,
      blockHash: event.blockHash,
      blockDaaScore: event.daaScore,
      minerId: event.minerId,
      reward: event.rewardAmount,
    });

    if (!result.success) {
      logger.error(
        `Failed to distribute rewards for block ${event.blockHash}: ${result.error ?? 'Unknown error'}`
      );
      throw new Error(`Reward distribution failed: ${result.error ?? 'Unknown error'}`);
    }

    logger.info(
      `Rewards distributed for block ${event.blockHash} ` +
      `(strategy: ${result.strategyName ?? 'unknown'}, miners: ${String(result.minerCount ?? 0)}, ` +
      `total: ${result.totalDistributed?.toString() ?? '0'})`
    );
  }
}
