/**
 * Qaspa Network Adapter
 *
 * Implements NetworkAdapter interface for Qaspa blockchain.
 * Uses wRPC (WebSocket RPC) via kaspa-wasm SDK for communication with Qaspa nodes.
 */

import {
  RpcClient,
  Encoding,
  type IGetBlockTemplateRequest,
  type ISubmitBlockRequest,
  type IRawBlock,
} from 'kaspa-wasm';

import { getErrorMessage } from '../utils/errors';
import type {
  NetworkAdapter,
  NetworkId,
  NetworkAdapterConfig,
  ReconnectConfig,
  BlockTemplate,
  Block,
  SubmitResult,
} from './types';
import { initWasm } from './wasm-init';
import { mapRpcBlockToInternal, mapInternalBlockToRpc, type RpcBlock } from './rpc-mapper';
import { isStealthAddress as checkStealthAddress } from '../stealth/address';
import { recordRpcLatency, poolMetrics } from '../monitoring/metrics';
import logger from '../utils/logger';
import { CircuitBreaker, CircuitBreakerOpenError, type CircuitState } from './circuit-breaker';

/**
 * Default reconnection configuration
 */
const DEFAULT_RECONNECT_CONFIG: ReconnectConfig = {
  maxRetries: 10,
  initialDelayMs: 1000,
  maxDelayMs: 30000,
  backoffMultiplier: 2,
};

/**
 * RPC timeout in milliseconds
 */
export const RPC_TIMEOUT_MS = 30000;

/**
 * Helper to add timeout to promises
 */
export function withTimeout<T>(promise: Promise<T>, timeoutMs: number, operation: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => {
      setTimeout(() => {
        reject(new Error(`${operation} timed out after ${String(timeoutMs)}ms`));
      }, timeoutMs);
    }),
  ]);
}

/**
 * Address prefixes for each network (Kaspa-compatible)
 */
const ADDRESS_PREFIXES: Record<NetworkId, string> = {
  mainnet: 'kaspa:',
  testnet: 'kaspatest:',
  devnet: 'kaspadev:',
};

/**
 * Qaspa Network Adapter implementation using kaspa-wasm RpcClient
 */
export class QaspaNetworkAdapter implements NetworkAdapter {
  readonly networkId: NetworkId;
  readonly addressPrefix: string;

  private rpcClient: RpcClient | null = null;
  private readonly rpcUrl: string;
  private readonly reconnectConfig: ReconnectConfig;

  private _isConnected = false;
  private shouldReconnect = true;
  private reconnectAttempt = 0;

  private templateSubscribers: Set<(template: BlockTemplate) => void> = new Set();
  private isTemplateSubscribed = false;
  private poolAddress = '';
  private extraData = '';

  /** Circuit breaker for RPC calls */
  private readonly circuitBreaker = new CircuitBreaker({
    name: 'rpc',
    failureThreshold: 5,
    resetTimeoutMs: 30000,
    halfOpenMaxCalls: 3,
  });

  constructor(config: NetworkAdapterConfig) {
    this.networkId = config.networkId;
    this.rpcUrl = config.rpcUrl;
    this.reconnectConfig = { ...DEFAULT_RECONNECT_CONFIG, ...config.reconnect };
    this.addressPrefix = ADDRESS_PREFIXES[config.networkId];
  }

  /**
   * Check if currently connected
   */
  get connected(): boolean {
    return this._isConnected;
  }

  /**
   * Get the RPC client for direct access (e.g., wallet operations)
   */
  getRpcClient(): RpcClient {
    if (!this.rpcClient) {
      throw new Error('RPC client not initialized. Call connect() first.');
    }
    return this.rpcClient;
  }

  /**
   * Set pool configuration for block templates
   * Must be called before subscribing to templates
   */
  setPoolConfig(poolAddress: string, extraData: string): void {
    this.poolAddress = poolAddress;
    this.extraData = extraData;
  }

  async connect(): Promise<void> {
    logger.info(`Connecting to Qaspa node at ${this.rpcUrl}`);

    // Initialize WASM SDK (WebSocket shim, panic hook)
    await initWasm();

    this.shouldReconnect = true;
    await this.doConnect();
  }

  private async doConnect(): Promise<void> {
    const startTime = Date.now();

    try {
      // Create RPC client with Borsh encoding
      this.rpcClient = new RpcClient({
        url: this.rpcUrl,
        encoding: Encoding.Borsh,
        networkId: this.networkId,
      });

      // Set up event listeners before connecting
      this.setupEventListeners();

      // Connect to node (starts background reconnect task)
      await this.rpcClient.connect();

      this._isConnected = true;
      this.reconnectAttempt = 0;
      poolMetrics.nodeConnected.set(1);
      recordRpcLatency('connect', Date.now() - startTime);
      logger.info('Connected to Qaspa node');
    } catch (error) {
      this._isConnected = false;
      poolMetrics.nodeConnected.set(0);
      const message = getErrorMessage(error);
      logger.error(`Failed to connect to Qaspa node: ${message}`);
      throw error;
    }
  }

  /**
   * Set up RPC event listeners
   */
  private setupEventListeners(): void {
    if (!this.rpcClient) return;

    // Connection events
    this.rpcClient.addEventListener('connect', () => {
      this._isConnected = true;
      this.reconnectAttempt = 0;
      poolMetrics.nodeConnected.set(1);
      logger.info('Connected to Qaspa node');

      // Re-subscribe to notifications after reconnect
      if (this.isTemplateSubscribed) {
        this.setupTemplateSubscription().catch((err: unknown) => {
          logger.error(`Failed to re-subscribe to block notifications: ${String(err)}`);
        });
      }
    });

    this.rpcClient.addEventListener('disconnect', () => {
      this._isConnected = false;
      poolMetrics.nodeConnected.set(0);
      logger.warn('Disconnected from Qaspa node');

      // RpcClient handles reconnection internally
      // But we track attempts for metrics
      if (this.shouldReconnect) {
        this.reconnectAttempt++;
        logger.info(`Will attempt reconnection (attempt ${String(this.reconnectAttempt)})`);
      }
    });
  }

  async disconnect(): Promise<void> {
    logger.info('Gracefully disconnecting from Qaspa node');

    // Stop reconnection attempts
    this.shouldReconnect = false;

    if (this.rpcClient) {
      try {
        await this.rpcClient.disconnect();
      } catch (error) {
        logger.warn(`Error during disconnect: ${(error as Error).message}`);
      }
      this.rpcClient = null;
    }

    this._isConnected = false;
    this.isTemplateSubscribed = false;
    poolMetrics.nodeConnected.set(0);
    logger.info('Disconnected from Qaspa node');
  }

  /**
   * Check if node is synced and ready for mining
   */
  async isReady(): Promise<boolean> {
    if (!this._isConnected || !this.rpcClient) {
      return false;
    }

    try {
      // Use getServerInfo() which has isSynced field
      logger.debug('Checking node readiness via getServerInfo...');
      const info = await withTimeout(this.rpcClient.getServerInfo(), RPC_TIMEOUT_MS, 'getServerInfo');
      logger.debug(`getServerInfo response: isSynced=${String(info.isSynced)}`);

      poolMetrics.nodeSynced.set(info.isSynced ? 1 : 0);

      // Get DAA score for metrics if synced
      if (info.isSynced) {
        try {
          const dagInfo = await this.rpcClient.getBlockDagInfo();
          poolMetrics.virtualDaaScore.set(Number(dagInfo.virtualDaaScore));
        } catch (dagError) {
          logger.debug(`DAG info optional error: ${String(dagError)}`);
        }
      }

      return info.isSynced;
    } catch (error) {
      const message = getErrorMessage(error);
      logger.error(`Failed to check node readiness: ${message}`);
      return false;
    }
  }

  /**
   * Get block template for mining
   */
  async getBlockTemplate(payAddress: string, extraData = ''): Promise<BlockTemplate> {
    const rpcClient = this.rpcClient;
    if (!this._isConnected || !rpcClient) {
      throw new Error('Not connected to node');
    }

    // Circuit breaker protection for RPC calls
    return this.circuitBreaker.execute(async () => {
      const startTime = Date.now();

      try {
        const request: IGetBlockTemplateRequest = {
          payAddress,
          extraData: extraData || undefined,
        };

        const response = await withTimeout(
          rpcClient.getBlockTemplate(request),
          RPC_TIMEOUT_MS,
          'getBlockTemplate'
        );

        recordRpcLatency('getBlockTemplate', Date.now() - startTime);

        // Debug: log response structure
        logger.debug(`getBlockTemplate response keys: ${Object.keys(response).join(', ')}`);
        logger.debug(`block keys: ${Object.keys(response.block).join(', ')}`);

        // Map RPC block to internal format
        const block = mapRpcBlockToInternal(response.block as unknown as RpcBlock);

        return {
          block,
          // isSynced is not in the TypeScript interface, use isReady() separately
          isSynced: true,
          timestamp: Date.now(),
        };
      } catch (error) {
        const message = getErrorMessage(error);
        logger.error(`getBlockTemplate failed: ${message}`);
        throw error;
      }
    });
  }

  /**
   * Submit mined block to network
   */
  async submitBlock(block: Block): Promise<SubmitResult> {
    const rpcClient = this.rpcClient;
    if (!this._isConnected || !rpcClient) {
      throw new Error('Not connected to node');
    }

    // CRITICAL: Validate mass field is present (Crescendo requirement)
    for (const tx of block.transactions) {
      if (typeof tx.mass !== 'bigint') {
        return {
          success: false,
          error: 'Transaction missing mass field - required for Crescendo',
        };
      }
    }

    // Circuit breaker protection for RPC calls
    return this.circuitBreaker.execute(async () => {
      const startTime = Date.now();

      try {
        // Map internal block to RPC format
        const rpcBlock = mapInternalBlockToRpc(block);

        const request: ISubmitBlockRequest = {
          block: rpcBlock as unknown as IRawBlock,
          allowNonDAABlocks: false, // Always false for pool
        };

        const response = await withTimeout(
          rpcClient.submitBlock(request),
          RPC_TIMEOUT_MS,
          'submitBlock'
        );

        recordRpcLatency('submitBlock', Date.now() - startTime);

        // Response structure: { report: { type: 'success' | 'reject', reason?: ... } }
        const reportType = (response.report as { type: string }).type;
        const success = reportType === 'success';

        if (success) {
          poolMetrics.blocksFound.inc();
          logger.info('Block submitted successfully!');
        } else {
          poolMetrics.blockRejections.inc();
          const reason = (response.report as { reason?: string }).reason ?? 'Unknown reason';
          logger.warn(`Block rejected: ${reason}`);
        }

        return {
          success,
          error: success ? undefined : (response.report as { reason?: string }).reason,
        };
      } catch (error) {
        const message = getErrorMessage(error);
        logger.error(`submitBlock failed: ${message}`);
        throw error;
      }
    });
  }

  validateAddress(address: string): boolean {
    // Check stealth addresses
    if (this.isStealthAddress(address)) {
      return true;
    }

    // Check regular addresses
    const lowerAddress = address.toLowerCase();
    if (!lowerAddress.startsWith(this.addressPrefix)) {
      return false;
    }

    // Basic length validation
    // Real validation would decode the address
    return address.length > 40;
  }

  isStealthAddress(address: string): boolean {
    return checkStealthAddress(address);
  }

  /**
   * Get current virtual DAA score
   * Used for block confirmation checking
   */
  async getVirtualDaaScore(): Promise<bigint> {
    if (!this._isConnected || !this.rpcClient) {
      throw new Error('Not connected to node');
    }

    try {
      const dagInfo = await withTimeout(
        this.rpcClient.getBlockDagInfo(),
        RPC_TIMEOUT_MS,
        'getBlockDagInfo'
      );
      return dagInfo.virtualDaaScore;
    } catch (error) {
      const message = getErrorMessage(error);
      logger.error(`getVirtualDaaScore failed: ${message}`);
      throw error;
    }
  }

  /**
   * Check if a block is in the selected parent chain
   * Returns null if block not found
   */
  async isBlockInChain(blockHash: string): Promise<boolean | null> {
    if (!this._isConnected || !this.rpcClient) {
      throw new Error('Not connected to node');
    }

    try {
      // Get block by hash with verbose data
      const response = await withTimeout(
        this.rpcClient.getBlock({
          hash: blockHash,
          includeTransactions: false,
        }),
        RPC_TIMEOUT_MS,
        'getBlock'
      );

      // Check verboseData for isChainBlock flag
      const verboseData = response.block.verboseData;
      if (verboseData && typeof verboseData.isChainBlock === 'boolean') {
        return verboseData.isChainBlock;
      }

      // If no verbose data, assume it's in chain if found
      // This is a fallback for nodes that don't return verbose data
      logger.debug(`Block ${blockHash} found but no isChainBlock data, assuming in chain`);
      return true;
    } catch (error) {
      const message = getErrorMessage(error);

      // Block not found is not an error for our purposes
      if (message.includes('not found') || message.includes('NotFound')) {
        return null;
      }

      logger.error(`isBlockInChain failed for ${blockHash}: ${message}`);
      throw error;
    }
  }

  /**
   * Subscribe to new block templates
   */
  subscribeBlockTemplates(callback: (template: BlockTemplate) => void): () => void {
    this.templateSubscribers.add(callback);

    // Set up subscription if not already done
    if (!this.isTemplateSubscribed && this.rpcClient && this._isConnected) {
      this.setupTemplateSubscription().catch((err: unknown) => {
        logger.error(`Failed to subscribe to block notifications: ${String(err)}`);
      });
    }

    // Return unsubscribe function
    return () => {
      this.templateSubscribers.delete(callback);
    };
  }

  /**
   * Set up block template subscription
   */
  private async setupTemplateSubscription(): Promise<void> {
    if (!this.rpcClient || this.isTemplateSubscribed) return;

    try {
      // Add event listener for block-added notifications
      this.rpcClient.addEventListener('block-added', () => {
        // Fetch new template when block is added
        this.fetchAndNotifyTemplate().catch((err: unknown) => {
          logger.error(`Failed to fetch template on block added: ${String(err)}`);
        });
      });

      // Subscribe to block-added notifications on the server
      await this.rpcClient.subscribeBlockAdded();

      this.isTemplateSubscribed = true;
      logger.info('Subscribed to block notifications');
    } catch (error) {
      const message = getErrorMessage(error);
      logger.error(`Failed to subscribe to blocks: ${message}`);
      throw error;
    }
  }

  /**
   * Fetch new template and notify subscribers
   */
  private async fetchAndNotifyTemplate(): Promise<void> {
    if (!this.poolAddress) {
      logger.warn('Pool address not set, cannot fetch template');
      return;
    }

    try {
      const template = await this.getBlockTemplate(this.poolAddress, this.extraData);
      this.notifyTemplateSubscribers(template);
    } catch (error) {
      const message = getErrorMessage(error);
      logger.error(`Failed to get template on block added: ${message}`);
    }
  }

  /**
   * Notify all subscribers of a new block template
   */
  protected notifyTemplateSubscribers(template: BlockTemplate): void {
    for (const callback of this.templateSubscribers) {
      try {
        callback(template);
      } catch (error) {
        logger.error(`Template subscriber error: ${(error as Error).message}`);
      }
    }
  }

  // ===========================================================================
  // CIRCUIT BREAKER
  // ===========================================================================

  /**
   * Get current circuit breaker state for metrics
   */
  getCircuitBreakerState(): CircuitState {
    return this.circuitBreaker.getState();
  }

  /**
   * Check if circuit breaker allows requests
   */
  canExecuteRpc(): boolean {
    return this.circuitBreaker.canExecute();
  }

  /**
   * Reset circuit breaker (for manual recovery)
   */
  resetCircuitBreaker(): void {
    this.circuitBreaker.reset();
  }
}

// Re-export for convenience
export { CircuitBreakerOpenError };
