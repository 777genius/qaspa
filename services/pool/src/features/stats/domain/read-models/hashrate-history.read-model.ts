/**
 * Hashrate History Read Model
 *
 * Immutable read model for miner hashrate time series.
 */

export interface HashrateHistoryReadModel {
  readonly id: bigint;
  readonly minerId: string;
  readonly hashrate: number;
  readonly reportedHashrate: number | null;
  readonly activeWorkers: number;
  readonly sharesCount: number;
  readonly periodMinutes: number;
  readonly recordedAt: Date;
}

export interface HashrateDataPoint {
  readonly recordedAt: Date;
  readonly hashrate: number;
}

export interface MinerHashrateHistory {
  readonly minerId: string;
  readonly dataPoints: HashrateDataPoint[];
  readonly averageHashrate: number;
  readonly peakHashrate: number;
}
