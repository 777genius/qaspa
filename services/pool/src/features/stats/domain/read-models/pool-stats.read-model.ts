/**
 * Pool Stats Read Model
 *
 * Immutable read model for pool-wide statistics.
 * Part of CQRS read side - no mutations.
 */

export interface PoolStatsReadModel {
  readonly id: number;
  readonly networkId: string;
  readonly networkHashrate: number | null;
  readonly networkDifficulty: number | null;
  readonly poolHashrate: number;
  readonly connectedMiners: number;
  readonly activeWorkers: number;
  readonly sharesAccepted: number;
  readonly sharesRejected: number;
  readonly blocksFound: number;
  readonly blocksConfirmed: number;
  readonly totalPaid: bigint;
  readonly recordedAt: Date;
}

export interface PoolStatsSnapshot {
  readonly hashrate: number;
  readonly networkHashrate: number | null;
  readonly difficulty: number | null;
  readonly miners: number;
  readonly workers: number;
  readonly blocksFound: number;
  readonly blocksConfirmed: number;
  readonly totalPaid: bigint;
  readonly updatedAt: Date;
}
