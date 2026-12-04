/**
 * Share Repository Interface
 *
 * Defines operations for share storage and retrieval.
 */

import type { Share } from '../entities';

export interface MinerShareStats {
  shareCount: number;
  totalDifficulty: bigint;
}

export interface IShareRepository {
  /**
   * Insert a single share
   */
  insert(share: Share): Promise<Share>;

  /**
   * Insert multiple shares in batch
   */
  insertBatch(shares: Share[]): Promise<void>;

  /**
   * Get shares within PPLNS window using stored procedure
   * Returns aggregated stats per miner
   */
  getPplnsWindow(
    blockDaaScore: bigint,
    windowSize: number
  ): Promise<Map<string, MinerShareStats>>;

  /**
   * Get last N valid shares before given DAA score
   */
  getLastNShares(windowSize: number, maxDaaScore: bigint): Promise<Share[]>;

  /**
   * Get shares in DAA score range
   */
  getSharesInRange(minDaaScore: bigint, maxDaaScore: bigint): Promise<Share[]>;

  /**
   * Count total valid shares
   */
  countValidShares(): Promise<number>;

  /**
   * Count shares in a window
   */
  countInWindow(blockDaaScore: bigint, windowSize: number): Promise<number>;

  /**
   * Delete old shares (retention cleanup)
   */
  deleteOlderThan(daaScore: bigint): Promise<number>;
}
