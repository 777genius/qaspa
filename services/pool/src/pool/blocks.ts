/**
 * Block Submitter
 *
 * Handles submission of solved blocks to the network.
 * CRITICAL: Must preserve mass field in all transactions!
 */

import type { NetworkAdapter, Block, SubmitResult } from '../network/types';
import { getErrorMessage } from '../utils/errors';
import logger from '../utils/logger';
import { getRedis, isRedisInitialized } from '../redis';

export class BlockSubmitter {
  private readonly submittedBlocks = new Map<string, SubmitResult>();
  private readonly maxCacheSize = 1000;

  constructor(private readonly network: NetworkAdapter) {}

  /**
   * Submit a solved block to the network
   * CRITICAL: Must preserve mass field in transactions!
   */
  async submitBlock(block: Block, minerId: string): Promise<SubmitResult> {
    const blockHash = this.calculateBlockHash(block);

    // Check if already submitted
    const cached = this.submittedBlocks.get(blockHash);
    if (cached) {
      logger.warn(`Block already submitted: ${blockHash}`);
      return cached;
    }

    // CRITICAL: Validate mass before submission
    this.validateMassFields(block);

    logger.info(
      `Submitting block (hash: ${blockHash}, miner: ${minerId}, daaScore: ${block.header.daaScore.toString()}, nonce: ${block.header.nonce.toString()})`
    );

    const result = await this.network.submitBlock(block);

    // Cache result
    this.submittedBlocks.set(blockHash, result);
    this.cleanupCache();

    if (result.success) {
      logger.info(`Block accepted! hash=${result.blockHash ?? blockHash}, miner=${minerId}`);

      // Store in Redis for tracking
      await this.storeBlockResult(result.blockHash ?? blockHash, minerId);
    } else {
      logger.error(`Block rejected: ${result.error ?? 'unknown error'} (hash: ${blockHash})`);
    }

    return result;
  }

  /**
   * CRITICAL: Validate all transactions have mass
   */
  private validateMassFields(block: Block): void {
    for (let i = 0; i < block.transactions.length; i++) {
      const tx = block.transactions[i];

      if (typeof tx.mass !== 'bigint') {
        throw new Error(
          `Cannot submit block: transaction ${String(i)} missing mass field. ` +
          'This will be rejected after Crescendo hardfork!'
        );
      }
    }
  }

  /**
   * Calculate block hash for local deduplication
   *
   * NOTE: This is NOT the real block hash - it's a composite key for
   * preventing duplicate submissions. The real block hash is returned
   * by the node upon acceptance and stored in SubmitResult.blockHash.
   *
   * Real hash calculation requires WASM (iteration 3) and involves:
   * - Serializing the block header
   * - Double Blake3 hash
   *
   * Current implementation is sufficient for deduplication because
   * merkleRoot + nonce combination is unique per solved block.
   */
  private calculateBlockHash(block: Block): string {
    return `${block.header.hashMerkleRoot}-${block.header.nonce.toString()}`;
  }

  /**
   * Store block result in Redis
   */
  private async storeBlockResult(blockHash: string, minerId: string): Promise<void> {
    if (!isRedisInitialized()) {
      logger.warn('Redis not initialized, skipping block storage');
      return;
    }

    try {
      const redis = getRedis();
      await redis.hSet(`block:${blockHash}`, {
        minerId,
        timestamp: Date.now().toString(),
        status: 'accepted',
      });

      // Set expiry for 30 days
      await redis.expire(`block:${blockHash}`, 30 * 24 * 60 * 60);
    } catch (error) {
      const message = getErrorMessage(error);
      logger.error(`Failed to store block in Redis: ${message}`);
    }
  }

  /**
   * Cleanup old cache entries
   */
  private cleanupCache(): void {
    if (this.submittedBlocks.size > this.maxCacheSize) {
      const keysToDelete = Array.from(this.submittedBlocks.keys()).slice(
        0,
        this.submittedBlocks.size - this.maxCacheSize
      );

      for (const key of keysToDelete) {
        this.submittedBlocks.delete(key);
      }
    }
  }

  /**
   * Get statistics
   */
  getStats(): { cachedBlocks: number } {
    return {
      cachedBlocks: this.submittedBlocks.size,
    };
  }
}
