/**
 * Payout Repository Interface
 *
 * Defines persistence operations for Payout aggregates.
 */

import type { StealthPayout } from '../entities';

export interface IPayoutRepository {
  /**
   * Find payout by ID
   */
  findById(id: number): Promise<StealthPayout | null>;

  /**
   * Find failed payouts eligible for retry
   */
  findFailedForRetry(maxRetries: number, limit?: number): Promise<StealthPayout[]>;

  /**
   * Find broadcasting payouts (for confirmation checking)
   */
  findBroadcasting(limit?: number): Promise<StealthPayout[]>;

  /**
   * Save payout
   */
  save(payout: StealthPayout): Promise<void>;

  /**
   * Count failed payouts
   */
  countFailed(): Promise<number>;

  /**
   * Count failed payouts eligible for retry
   */
  countRetryable(maxRetries: number): Promise<number>;
}
