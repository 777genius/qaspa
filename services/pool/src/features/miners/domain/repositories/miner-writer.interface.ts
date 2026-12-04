/**
 * Miner Writer Interface (ISP)
 *
 * Write operations for miners.
 */

import type { Miner } from '../entities';

export interface IMinerWriter {
  /**
   * Create new miner
   */
  insert(miner: Miner): Promise<Miner>;

  /**
   * Update existing miner
   */
  save(miner: Miner): Promise<void>;

  /**
   * Upsert miner (create if not exists, update if exists)
   * Useful for share submission when miner might not exist
   */
  upsert(miner: Miner): Promise<Miner>;

  /**
   * Add reward to miner balance (atomic operation)
   * Returns updated balance
   */
  addReward(minerId: string, amount: bigint): Promise<bigint>;

  /**
   * Deduct payout from miner balance (atomic operation)
   * Returns false if insufficient balance
   */
  deductPayout(minerId: string, amount: bigint): Promise<boolean>;
}
