/**
 * Shared TypeScript types for qaspa-pool
 */

export interface StealthAddress {
  prefix: 'qs' | 'qstest';
  scanPubkey: Uint8Array;
  spendPubkey: Uint8Array;
  encoded: string;
}

export interface BlockTemplate {
  block: {
    header: BlockHeader;
    transactions: Transaction[];
  };
  isSynced: boolean;
  timestamp: number;
}

export interface BlockHeader {
  version: number;
  parentsByLevel: string[][];
  hashMerkleRoot: string;
  timestamp: bigint;
  bits: number;
  nonce: bigint;
  daaScore: bigint;
  blueWork: string;
  blueScore: bigint;
}

export interface Transaction {
  version: number;
  inputs: TransactionInput[];
  outputs: TransactionOutput[];
  lockTime: bigint;
  subnetworkId: string;
  gas: bigint;
  payload: string;
  mass: bigint; // CRITICAL: must always be present for Crescendo
}

export interface TransactionInput {
  previousOutpoint: {
    transactionId: string;
    index: number;
  };
  signatureScript: string;
  sequence: bigint;
}

export interface TransactionOutput {
  amount: bigint;
  scriptPublicKey: {
    version: number;
    script: string;
  };
}

export interface MinerConnection {
  id: string;
  address: string;
  workerName: string;
  difficulty: number;
  hashrate: number;
  connectedAt: Date;
  lastShareAt: Date | null;
  isStealthAddress: boolean;
  stealthAddress?: StealthAddress;
}

export interface Share {
  minerId: string;
  jobId: string;
  nonce: string;
  difficulty: number;
  isValid: boolean;
  isBlock: boolean;
  timestamp: Date;
}

export type NetworkType = 'mainnet' | 'testnet' | 'devnet';
