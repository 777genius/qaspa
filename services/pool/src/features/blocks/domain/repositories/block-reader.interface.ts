/**
 * Block Reader Interface (ISP)
 *
 * Read-only operations for Block aggregate.
 */

import type { Block } from '../entities';

export interface IBlockReader {
  /**
   * Find block by ID
   */
  findById(id: number): Promise<Block | null>;

  /**
   * Find block by hash
   */
  findByHash(hash: string): Promise<Block | null>;

  /**
   * Find all pending blocks
   */
  findPendingBlocks(): Promise<Block[]>;

  /**
   * Get pending blocks count
   */
  countPending(): Promise<number>;
}
