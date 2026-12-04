/**
 * Miner Reader Interface (ISP)
 *
 * Read-only operations for miners.
 */

import type { Miner } from '../entities';

export interface IMinerReader {
  /**
   * Find miner by database ID
   */
  findById(id: number): Promise<Miner | null>;

  /**
   * Find miner by miner ID (address)
   */
  findByMinerId(minerId: string): Promise<Miner | null>;

  /**
   * Find miners with balance above threshold
   */
  findWithMinimumBalance(threshold: bigint): Promise<Miner[]>;

  /**
   * Find active miners (had shares recently)
   */
  findActiveMiners(thresholdMinutes?: number): Promise<Miner[]>;

  /**
   * Find stealth miners
   */
  findStealthMiners(): Promise<Miner[]>;

  /**
   * Count all miners
   */
  count(): Promise<number>;

  /**
   * Count active miners
   */
  countActive(thresholdMinutes?: number): Promise<number>;
}
