/**
 * Worker Stats Read Model
 *
 * Immutable read model for worker statistics.
 */

export interface WorkerStatsReadModel {
  readonly id: number;
  readonly minerId: string;
  readonly workerName: string;
  readonly hashrate: number;
  readonly reportedHashrate: number | null;
  readonly sharesAccepted: number;
  readonly sharesRejected: number;
  readonly currentDifficulty: number;
  readonly isOnline: boolean;
  readonly lastShareAt: Date | null;
  readonly recordedAt: Date;
}

export interface WorkerSummary {
  readonly workerName: string;
  readonly hashrate: number;
  readonly isOnline: boolean;
  readonly acceptRate: number;
  readonly lastActivity: Date | null;
}

export interface MinerWorkersSummary {
  readonly minerId: string;
  readonly totalWorkers: number;
  readonly onlineWorkers: number;
  readonly totalHashrate: number;
  readonly workers: WorkerSummary[];
}
