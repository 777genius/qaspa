/**
 * Stealth Payout Entity
 *
 * Extends Payout with stealth-specific properties.
 */

import { Payout, type PayoutProps } from './payout.entity';

export interface StealthPayoutProps extends PayoutProps {
  ephemeralPubkey: Buffer;
  viewTag: number;
  destinationPubkey: Buffer;
  outputIndex: number | null;
  blockHash: string | null;
  blockDaaScore: bigint | null;
}

export class StealthPayout extends Payout {
  private readonly ephemeralPubkey: Buffer;
  private readonly viewTag: number;
  private readonly destinationPubkey: Buffer;
  private outputIndex: number | null;
  private blockHash: string | null;
  private blockDaaScore: bigint | null;

  constructor(props: StealthPayoutProps) {
    super(props);
    this.ephemeralPubkey = props.ephemeralPubkey;
    this.viewTag = props.viewTag;
    this.destinationPubkey = props.destinationPubkey;
    this.outputIndex = props.outputIndex;
    this.blockHash = props.blockHash;
    this.blockDaaScore = props.blockDaaScore;
  }

  // ==========================================================================
  // GETTERS
  // ==========================================================================

  getEphemeralPubkey(): Buffer {
    return this.ephemeralPubkey;
  }

  getViewTag(): number {
    return this.viewTag;
  }

  getDestinationPubkey(): Buffer {
    return this.destinationPubkey;
  }

  getOutputIndex(): number | null {
    return this.outputIndex;
  }

  getBlockHash(): string | null {
    return this.blockHash;
  }

  getBlockDaaScore(): bigint | null {
    return this.blockDaaScore;
  }

  // ==========================================================================
  // DOMAIN LOGIC
  // ==========================================================================

  /**
   * Confirm with block details
   */
  confirmWithBlock(
    outputIndex: number,
    blockHash: string,
    blockDaaScore: bigint
  ): void {
    if (!this.status.isBroadcasting()) {
      throw new Error(
        `Cannot confirm payout: status is ${this.status.toString()}, expected BROADCASTING`
      );
    }
    if (outputIndex < 0) {
      throw new Error('outputIndex cannot be negative');
    }
    if (!blockHash || blockHash.trim() === '') {
      throw new Error('blockHash cannot be empty');
    }

    this.markConfirmed();
    this.outputIndex = outputIndex;
    this.blockHash = blockHash;
    this.blockDaaScore = blockDaaScore;
  }

  // ==========================================================================
  // SERIALIZATION
  // ==========================================================================

  toJSON(): Record<string, unknown> {
    return {
      id: this.id,
      minerId: this.minerId,
      workerName: this.workerName,
      amount: this.amount.toString(),
      status: this.status.toString(),
      errorMessage: this.errorMessage,
      retryCount: this.retryCount,
      transactionId: this.transactionId,
      outputIndex: this.outputIndex,
      blockHash: this.blockHash,
      blockDaaScore: this.blockDaaScore?.toString() ?? null,
      createdAt: this.createdAt.toISOString(),
      updatedAt: this.updatedAt.toISOString(),
      confirmedAt: this.confirmedAt?.toISOString() ?? null,
    };
  }
}
