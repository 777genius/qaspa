/**
 * Network module
 *
 * Provides abstraction for blockchain network operations.
 * Currently supports Qaspa (Kaspa fork with stealth addresses).
 */

export {
  // Types
  type NetworkAdapter,
  type NetworkId,
  type NetworkAdapterConfig,
  type ReconnectConfig,
  type BlockTemplate,
  type Block,
  type BlockHeader,
  type Transaction,
  type TransactionInput,
  type TransactionOutput,
  type SubmitResult,
  type BlockDagInfo,
} from './types';

export { QaspaNetworkAdapter, withTimeout, RPC_TIMEOUT_MS } from './qaspa-adapter';
export { withReconnect, createRetryWrapper, type ReconnectOptions } from './reconnect';
export { initWasm, isWasmInitialized } from './wasm-init';
export {
  mapRpcBlockToInternal,
  mapInternalBlockToRpc,
  type RpcBlock,
  type RpcBlockHeader,
  type RpcTransaction,
} from './rpc-mapper';
