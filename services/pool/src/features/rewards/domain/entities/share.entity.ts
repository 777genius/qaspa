/**
 * Share Entity
 *
 * Represents a miner's share submission.
 * Used for PPLNS reward calculation.
 */

export interface ShareProps {
  id?: bigint;
  minerId: string;
  workerName?: string | null;
  jobId: string;
  nonce: string;
  difficulty: number;
  shareDiff: number;
  isValid: boolean;
  isBlock: boolean;
  blockHash?: string | null;
  blockDaaScore?: bigint | null;
  blockReward?: bigint | null;
  createdAt?: Date;
}

export class Share {
  readonly id?: bigint;
  readonly minerId: string;
  readonly workerName: string | null;
  readonly jobId: string;
  readonly nonce: string;
  readonly difficulty: number;
  readonly shareDiff: number;
  readonly isValid: boolean;
  readonly isBlock: boolean;
  readonly blockHash: string | null;
  readonly blockDaaScore: bigint | null;
  readonly blockReward: bigint | null;
  readonly createdAt: Date;

  constructor(props: ShareProps) {
    this.id = props.id;
    this.minerId = props.minerId;
    this.workerName = props.workerName ?? null;
    this.jobId = props.jobId;
    this.nonce = props.nonce;
    this.difficulty = props.difficulty;
    this.shareDiff = props.shareDiff;
    this.isValid = props.isValid;
    this.isBlock = props.isBlock;
    this.blockHash = props.blockHash ?? null;
    this.blockDaaScore = props.blockDaaScore ?? null;
    this.blockReward = props.blockReward ?? null;
    this.createdAt = props.createdAt ?? new Date();
  }

  /**
   * Get DAA score (alias for blockDaaScore for strategy compatibility)
   */
  get daaScore(): bigint {
    return this.blockDaaScore ?? 0n;
  }

  /**
   * Check if share is valid for PPLNS calculation
   */
  isValidForPplns(): boolean {
    return this.isValid && this.difficulty > 0;
  }

  /**
   * Check if this share found a block
   */
  foundBlock(): boolean {
    return this.isBlock && this.blockHash !== null;
  }
}
