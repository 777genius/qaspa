/**
 * RPC Type Mapper
 *
 * Maps between WASM RPC types and internal pool types.
 * WASM uses IRawBlock/IRawHeader with bigint fields.
 * Internal types have slightly different field names.
 *
 * CRITICAL: Preserves mass field for Crescendo compatibility!
 */

import type {
  Block,
  BlockHeader,
  Transaction,
  TransactionInput,
  TransactionOutput,
} from './types';

/**
 * WASM RPC types from kaspa-wasm
 * These are simplified versions - actual types are more complex
 */
export interface RpcBlock {
  header: RpcBlockHeader;
  transactions: RpcTransaction[];
}

export interface RpcBlockHeader {
  version: number;
  parentsByLevel: string[][];
  hashMerkleRoot: string;
  acceptedIdMerkleRoot: string;
  utxoCommitment: string;
  timestamp: bigint;
  bits: number;
  nonce: bigint;
  daaScore: bigint;
  blueWork: bigint | string;
  blueScore: bigint;
  pruningPoint: string;
}

export interface RpcTransaction {
  version: number;
  inputs: RpcTransactionInput[];
  outputs: RpcTransactionOutput[];
  lockTime: bigint;
  subnetworkId: string;
  gas: bigint;
  payload: string;
  mass?: bigint;
}

export interface RpcTransactionInput {
  previousOutpoint: { transactionId: string; index: number };
  signatureScript?: string;
  sequence: bigint;
  sigOpCount: number;
}

export interface RpcTransactionOutput {
  value: bigint;
  scriptPublicKey: RpcScriptPublicKey | string;
}

export interface RpcScriptPublicKey {
  version: number;
  script: string;
}

/**
 * Map RPC block to internal Block type.
 *
 * @param rpc - Block from RPC response (IRawBlock)
 * @returns Internal Block structure
 */
export function mapRpcBlockToInternal(rpc: RpcBlock): Block {
  return {
    header: mapRpcHeaderToInternal(rpc.header),
    transactions: rpc.transactions.map(mapRpcTransactionToInternal),
  };
}

/**
 * Map RPC header to internal BlockHeader.
 */
function mapRpcHeaderToInternal(rpc: RpcBlockHeader): BlockHeader {
  return {
    version: rpc.version,
    parentsByLevel: rpc.parentsByLevel,
    hashMerkleRoot: rpc.hashMerkleRoot,
    acceptedIdMerkleRoot: rpc.acceptedIdMerkleRoot,
    utxoCommitment: rpc.utxoCommitment,
    timestamp: rpc.timestamp,
    bits: rpc.bits,
    nonce: rpc.nonce,
    daaScore: rpc.daaScore,
    blueWork: typeof rpc.blueWork === 'bigint' ? rpc.blueWork.toString(16) : rpc.blueWork,
    blueScore: rpc.blueScore,
    pruningPoint: rpc.pruningPoint,
  };
}

/**
 * Map RPC transaction to internal Transaction.
 * CRITICAL: Preserves mass field!
 */
function mapRpcTransactionToInternal(rpc: RpcTransaction): Transaction {
  return {
    version: rpc.version,
    inputs: rpc.inputs.map(mapRpcInputToInternal),
    outputs: rpc.outputs.map(mapRpcOutputToInternal),
    lockTime: rpc.lockTime,
    subnetworkId: rpc.subnetworkId,
    gas: rpc.gas,
    payload: rpc.payload,
    // CRITICAL: Preserve mass for Crescendo (10 BPS)
    mass: rpc.mass ?? 0n,
  };
}

/**
 * Map RPC transaction input to internal TransactionInput.
 */
function mapRpcInputToInternal(rpc: RpcTransactionInput): TransactionInput {
  return {
    previousOutpoint: {
      transactionId: rpc.previousOutpoint.transactionId,
      index: rpc.previousOutpoint.index,
    },
    signatureScript: rpc.signatureScript ?? '',
    sequence: rpc.sequence,
    sigOpCount: rpc.sigOpCount,
  };
}

/**
 * Map RPC transaction output to internal TransactionOutput.
 */
function mapRpcOutputToInternal(rpc: RpcTransactionOutput): TransactionOutput {
  const scriptPubKey = normalizeScriptPublicKey(rpc.scriptPublicKey);
  return {
    amount: rpc.value,
    scriptPublicKey: {
      version: scriptPubKey.version,
      script: scriptPubKey.script,
    },
  };
}

/**
 * Normalize scriptPublicKey which can be string or object.
 */
function normalizeScriptPublicKey(spk: RpcScriptPublicKey | string): RpcScriptPublicKey {
  if (typeof spk === 'string') {
    // If it's just a hex string, assume version 0
    return { version: 0, script: spk };
  }
  return spk;
}

// ============================================================================
// Internal to RPC mapping (for submitBlock)
// ============================================================================

/**
 * Map internal Block to RPC format for submitBlock.
 *
 * @param block - Internal Block structure
 * @returns RPC block format (IRawBlock)
 */
export function mapInternalBlockToRpc(block: Block): RpcBlock {
  return {
    header: mapInternalHeaderToRpc(block.header),
    transactions: block.transactions.map(mapInternalTransactionToRpc),
  };
}

/**
 * Map internal BlockHeader to RPC format.
 */
function mapInternalHeaderToRpc(header: BlockHeader): RpcBlockHeader {
  return {
    version: header.version,
    parentsByLevel: header.parentsByLevel,
    hashMerkleRoot: header.hashMerkleRoot,
    acceptedIdMerkleRoot: header.acceptedIdMerkleRoot,
    utxoCommitment: header.utxoCommitment,
    timestamp: header.timestamp,
    bits: header.bits,
    nonce: header.nonce,
    daaScore: header.daaScore,
    blueWork: header.blueWork,
    blueScore: header.blueScore,
    pruningPoint: header.pruningPoint,
  };
}

/**
 * Map internal Transaction to RPC format.
 * CRITICAL: Preserves mass field!
 */
function mapInternalTransactionToRpc(tx: Transaction): RpcTransaction {
  return {
    version: tx.version,
    inputs: tx.inputs.map(mapInternalInputToRpc),
    outputs: tx.outputs.map(mapInternalOutputToRpc),
    lockTime: tx.lockTime,
    subnetworkId: tx.subnetworkId,
    gas: tx.gas,
    payload: tx.payload,
    // CRITICAL: Preserve mass for Crescendo
    mass: tx.mass,
  };
}

/**
 * Map internal TransactionInput to RPC format.
 */
function mapInternalInputToRpc(input: TransactionInput): RpcTransactionInput {
  return {
    previousOutpoint: {
      transactionId: input.previousOutpoint.transactionId,
      index: input.previousOutpoint.index,
    },
    signatureScript: input.signatureScript,
    sequence: input.sequence,
    sigOpCount: input.sigOpCount,
  };
}

/**
 * Map internal TransactionOutput to RPC format.
 */
function mapInternalOutputToRpc(output: TransactionOutput): RpcTransactionOutput {
  return {
    value: output.amount,
    scriptPublicKey: {
      version: output.scriptPublicKey.version,
      script: output.scriptPublicKey.script,
    },
  };
}
