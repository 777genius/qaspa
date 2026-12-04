/**
 * Block Writer Interface (ISP)
 *
 * Write operations for Block aggregate.
 */

import type { Block } from '../entities';

export interface IBlockWriter {
  /**
   * Save block (update)
   * Returns true if update succeeded, false if block was already processed (race condition)
   */
  save(block: Block): Promise<boolean>;

  /**
   * Insert new block
   */
  insert(block: Block): Promise<Block>;
}
