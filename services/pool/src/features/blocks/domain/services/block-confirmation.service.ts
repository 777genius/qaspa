/**
 * Block Confirmation Service
 *
 * Domain service for block confirmation logic.
 * Checks pending blocks against the network and confirms/orphans them.
 */

import type { IBlockRepository } from '../repositories';
import type { IEventEmitter } from '../../../../core';
import type { Block } from '../entities';
import { getErrorMessage } from '../../../../utils/errors';
import logger from '../../../../utils/logger';

/**
 * Network adapter interface for block confirmation
 */
export interface INetworkAdapter {
  /**
   * Get current virtual DAA score
   */
  getVirtualDaaScore(): Promise<bigint>;

  /**
   * Check if block is in the selected chain
   */
  isBlockInChain(blockHash: string): Promise<boolean | null>;
}

export interface ConfirmationResult {
  confirmed: number;
  orphaned: number;
  updated: number;
  errors: number;
}

export interface BlockConfirmationConfig {
  /**
   * Number of confirmations required before block is considered mature
   */
  confirmationsRequired: number;

  /**
   * Maximum blocks to process per run
   */
  batchSize: number;
}

const DEFAULT_CONFIG: BlockConfirmationConfig = {
  confirmationsRequired: 100,
  batchSize: 50,
};

export class BlockConfirmationService {
  private readonly config: BlockConfirmationConfig;

  constructor(
    private readonly blockRepo: IBlockRepository,
    private readonly networkAdapter: INetworkAdapter,
    private readonly eventEmitter: IEventEmitter,
    config?: Partial<BlockConfirmationConfig>
  ) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Process all pending blocks and confirm/orphan mature ones
   */
  async confirmMatureBlocks(): Promise<ConfirmationResult> {
    const result: ConfirmationResult = {
      confirmed: 0,
      orphaned: 0,
      updated: 0,
      errors: 0,
    };

    try {
      // Get current DAA score from network
      const currentDaaScore = await this.networkAdapter.getVirtualDaaScore();

      // Get pending blocks
      const pendingBlocks = await this.blockRepo.findPendingBlocks();

      if (pendingBlocks.length === 0) {
        return result;
      }

      logger.debug(
        `Processing ${String(pendingBlocks.length)} pending blocks (currentDaaScore: ${currentDaaScore.toString()})`
      );

      // Process each block
      for (const block of pendingBlocks.slice(0, this.config.batchSize)) {
        try {
          const processResult = await this.processBlock(block, currentDaaScore);

          // Skip if block was already processed by another job (race condition)
          if (processResult.alreadyProcessed) {
            logger.debug(
              `Block ${block.getBlockHash()} already processed by another job, skipping`
            );
            continue;
          }

          switch (processResult.action) {
            case 'confirmed':
              result.confirmed++;
              break;
            case 'orphaned':
              result.orphaned++;
              break;
            case 'updated':
              result.updated++;
              break;
          }

          // Only emit events if we actually updated the block (not already processed)
          const events = block.pullDomainEvents();
          try {
            await this.eventEmitter.emitAll(events);
          } catch (eventError) {
            const errMsg = eventError instanceof Error ? eventError.message : String(eventError);
            logger.error(
              `Failed to emit events for block ${block.getBlockHash()}: ${errMsg}`
            );
            // Continue processing - block status is already saved
          }
        } catch (error) {
          result.errors++;
          const errMsg = getErrorMessage(error);
          logger.error(
            `Failed to process block ${block.getBlockHash()}: ${errMsg}`
          );
        }
      }
    } catch (error) {
      const errMsg = getErrorMessage(error);
      logger.error(`Block confirmation service error: ${errMsg}`);
      throw error;
    }

    return result;
  }

  /**
   * Process a single block
   * Returns action taken and whether block was already processed by another job
   */
  private async processBlock(
    block: Block,
    currentDaaScore: bigint
  ): Promise<{ action: 'confirmed' | 'orphaned' | 'updated' | 'skipped'; alreadyProcessed: boolean }> {
    // Set maturity score if not set
    if (!block.getMaturityDaaScore()) {
      block.setMaturityDaaScore(this.config.confirmationsRequired);
    }

    // Update confirmation count
    block.updateConfirmations(currentDaaScore);

    // Check if block is mature enough for final decision
    if (!block.isReadyForConfirmation(currentDaaScore)) {
      await this.blockRepo.save(block);
      return { action: 'updated', alreadyProcessed: false };
    }

    // Check if block is in the selected chain
    const isInChain = await this.networkAdapter.isBlockInChain(
      block.getBlockHash()
    );

    if (isInChain === null) {
      // Block not found - orphan it
      block.orphan('Block not found in chain');
      const saved = await this.blockRepo.save(block);
      if (!saved) {
        return { action: 'orphaned', alreadyProcessed: true };
      }
      logger.info(
        `Block orphaned (hash: ${block.getBlockHash()}, reason: not found)`
      );
      return { action: 'orphaned', alreadyProcessed: false };
    }

    if (isInChain) {
      // Block is in chain - confirm it
      block.confirm();
      const saved = await this.blockRepo.save(block);
      if (!saved) {
        return { action: 'confirmed', alreadyProcessed: true };
      }
      logger.info(
        `Block confirmed (hash: ${block.getBlockHash()}, miner: ${block.getMinerId()}, reward: ${block.getNetReward().toString()})`
      );
      return { action: 'confirmed', alreadyProcessed: false };
    } else {
      // Block is not in selected chain - orphan it
      block.orphan('Not in selected chain');
      const saved = await this.blockRepo.save(block);
      if (!saved) {
        return { action: 'orphaned', alreadyProcessed: true };
      }
      logger.info(
        `Block orphaned (hash: ${block.getBlockHash()}, reason: not in selected chain)`
      );
      return { action: 'orphaned', alreadyProcessed: false };
    }
  }

  /**
   * Get current pending blocks count
   */
  async getPendingCount(): Promise<number> {
    return this.blockRepo.countPending();
  }
}
