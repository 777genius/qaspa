/**
 * Network adapter interface and types
 * Abstracts blockchain-specific operations for Qaspa pool
 */

/**
 * Supported network types
 */
export type NetworkId = 'mainnet' | 'testnet' | 'devnet';

/**
 * Network adapter interface
 * Abstracts blockchain-specific operations
 */
export interface NetworkAdapter {
  /** Network identifier */
  readonly networkId: NetworkId;

  /** Address prefix (qaspa:, qtest:, qdev:) */
  readonly addressPrefix: string;

  /** Connect to node */
  connect(): Promise<void>;

  /** Disconnect from node */
  disconnect(): Promise<void>;

  /** Check if connected and synced */
  isReady(): Promise<boolean>;

  /** Get block template for mining */
  getBlockTemplate(payAddress: string, extraData?: string): Promise<BlockTemplate>;

  /** Submit solved block */
  submitBlock(block: Block): Promise<SubmitResult>;

  /** Validate address format */
  validateAddress(address: string): boolean;

  /** Check if stealth address */
  isStealthAddress(address: string): boolean;

  /** Subscribe to new block templates */
  subscribeBlockTemplates(callback: (template: BlockTemplate) => void): () => void;

  /** Get underlying RPC client (for wallet operations) */
  getRpcClient(): unknown;
}

/**
 * Block template from node
 */
export interface BlockTemplate {
  block: Block;
  isSynced: boolean;
  timestamp: number;
}

/**
 * Block structure
 */
export interface Block {
  header: BlockHeader;
  transactions: Transaction[];
}

/**
 * Block header
 */
export interface BlockHeader {
  version: number;
  parentsByLevel: string[][];
  hashMerkleRoot: string;
  acceptedIdMerkleRoot: string;
  utxoCommitment: string;
  timestamp: bigint;
  bits: number;
  nonce: bigint;
  daaScore: bigint;
  blueWork: string;
  blueScore: bigint;
  pruningPoint: string;
}

/**
 * Transaction input
 */
export interface TransactionInput {
  previousOutpoint: {
    transactionId: string;
    index: number;
  };
  signatureScript: string;
  sequence: bigint;
  sigOpCount: number;
}

/**
 * Transaction output
 */
export interface TransactionOutput {
  amount: bigint;
  scriptPublicKey: {
    version: number;
    script: string;
  };
}

/**
 * Transaction with mass (Crescendo critical!)
 */
export interface Transaction {
  version: number;
  inputs: TransactionInput[];
  outputs: TransactionOutput[];
  lockTime: bigint;
  subnetworkId: string;
  gas: bigint;
  payload: string;
  /** CRITICAL: Must preserve for Crescendo (10 BPS) */
  mass: bigint;
}

/**
 * Submit block result
 */
export interface SubmitResult {
  success: boolean;
  blockHash?: string;
  error?: string;
}

/**
 * Block DAG info from node
 */
export interface BlockDagInfo {
  networkName: string;
  blockCount: bigint;
  headerCount: bigint;
  tipHashes: string[];
  difficulty: number;
  pastMedianTime: bigint;
  virtualParentHashes: string[];
  pruningPointHash: string;
  virtualDaaScore: bigint;
  isSynced: boolean;
}

/**
 * Reconnection configuration
 */
export interface ReconnectConfig {
  /** Maximum reconnection attempts before giving up */
  maxRetries: number;
  /** Initial delay between reconnection attempts (ms) */
  initialDelayMs: number;
  /** Maximum delay between reconnection attempts (ms) */
  maxDelayMs: number;
  /** Exponential backoff multiplier */
  backoffMultiplier: number;
}

/**
 * Network adapter configuration
 */
export interface NetworkAdapterConfig {
  networkId: NetworkId;
  rpcUrl: string;
  reconnect?: Partial<ReconnectConfig>;
}
