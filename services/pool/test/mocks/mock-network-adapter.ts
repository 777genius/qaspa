/**
 * Mock Network Adapter for E2E Tests
 *
 * Implements INetworkAdapter interface with configurable behavior
 * for testing block confirmation logic without real kaspad.
 */

import type { INetworkAdapter } from '../../src/features/blocks/domain/services/block-confirmation.service';

export class MockNetworkAdapter implements INetworkAdapter {
  // Configurable state
  private _currentDaaScore = 100000n;
  private _blocksInChain = new Set<string>();
  private _blocksNotFound = new Set<string>();

  // ==========================================================================
  // TEST CONFIGURATION METHODS
  // ==========================================================================

  /**
   * Set current DAA score
   */
  setCurrentDaaScore(score: bigint): void {
    this._currentDaaScore = score;
  }

  /**
   * Get current DAA score (for assertions)
   */
  getCurrentDaaScore(): bigint {
    return this._currentDaaScore;
  }

  /**
   * Advance DAA score by delta
   */
  advanceDaaScore(delta: bigint): void {
    this._currentDaaScore += delta;
  }

  /**
   * Mark block as being in the selected chain
   */
  addBlockToChain(hash: string): void {
    this._blocksInChain.add(hash);
    this._blocksNotFound.delete(hash);
  }

  /**
   * Remove block from selected chain (for orphan simulation)
   */
  removeBlockFromChain(hash: string): void {
    this._blocksInChain.delete(hash);
  }

  /**
   * Mark block as not found (returns null from isBlockInChain)
   */
  markBlockNotFound(hash: string): void {
    this._blocksNotFound.add(hash);
    this._blocksInChain.delete(hash);
  }

  /**
   * Check if block is marked as in chain
   */
  isInChain(hash: string): boolean {
    return this._blocksInChain.has(hash);
  }

  /**
   * Reset all state
   */
  reset(): void {
    this._currentDaaScore = 100000n;
    this._blocksInChain.clear();
    this._blocksNotFound.clear();
  }

  // ==========================================================================
  // INetworkAdapter IMPLEMENTATION
  // ==========================================================================

  /**
   * Get current virtual DAA score from "network"
   */
  async getVirtualDaaScore(): Promise<bigint> {
    return this._currentDaaScore;
  }

  /**
   * Check if block is in the selected chain
   *
   * Returns:
   * - true: block is in chain (confirm)
   * - false: block exists but not in selected chain (orphan)
   * - null: block not found (orphan with "not found" reason)
   */
  async isBlockInChain(blockHash: string): Promise<boolean | null> {
    if (this._blocksNotFound.has(blockHash)) {
      return null;
    }
    return this._blocksInChain.has(blockHash);
  }
}
