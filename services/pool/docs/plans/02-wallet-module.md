# Phase 2: Wallet Module

**Design Document — Phase 2 of 6**

| Field | Value |
|-------|-------|
| Parent Document | [00-overview.md](./00-overview.md) |
| Duration | 4 days |
| Status | Draft |

---

## Table of Contents

1. [Overview](#overview)
2. [Architecture](#architecture)
3. [Day 3: Core Wallet Operations](#day-3-core-wallet-operations)
4. [Day 4: Transaction Building](#day-4-transaction-building)
5. [Day 5: Retry Logic & Error Handling](#day-5-retry-logic--error-handling)
6. [Day 6: Testing](#day-6-testing)
7. [Edge Cases & Error Handling](#edge-cases--error-handling)
8. [Security Considerations](#security-considerations)

---

## Overview

The Wallet Module is responsible for:
- Managing the pool's wallet (balance, UTXOs)
- Creating and signing transactions
- Broadcasting transactions to the network
- Tracking transaction confirmation status

### Key Dependencies

```typescript
// From kaspa-wasm
import {
  PrivateKey,
  PublicKey,
  Address,
  RpcClient,
  Generator,
  GeneratorSettings,
  PendingTransaction,
  UtxoEntries,
  UtxoEntry,
} from 'kaspa-wasm';
```

---

## Architecture

### Module Structure

```
src/wallet/
├── index.ts                           # Public exports
├── domain/
│   ├── wallet.interface.ts            # Interfaces (from Phase 1)
│   ├── transaction.entity.ts          # Transaction entity
│   └── errors.ts                      # Custom error types
├── application/
│   ├── wallet.service.ts              # Orchestration layer
│   └── utxo-selector.ts               # UTXO selection logic
└── infrastructure/
    ├── kaspa-wallet.adapter.ts        # Main wallet implementation
    └── transaction-builder.ts         # Transaction construction
```

### Class Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                        Wallet (interface)                    │
├─────────────────────────────────────────────────────────────┤
│ + getAddress(): string                                       │
│ + getBalance(): Promise<bigint>                             │
│ + getUtxos(): Promise<Utxo[]>                              │
│ + getSpendableUtxos(): Promise<Utxo[]>                     │
│ + sendTransaction(outputs): Promise<TransactionResult>      │
│ + sendTransactionWithRetry(outputs, maxRetries): Promise    │
│ + getTransactionStatus(txId): Promise<TransactionStatusInfo>│
│ + waitForConfirmation(txId, timeout): Promise<boolean>      │
│ + initialize(): Promise<void>                               │
│ + shutdown(): Promise<void>                                 │
│ + isHealthy(): Promise<boolean>                             │
└─────────────────────────────────────────────────────────────┘
                              ▲
                              │ implements
                              │
┌─────────────────────────────────────────────────────────────┐
│                    KaspaWalletAdapter                        │
├─────────────────────────────────────────────────────────────┤
│ - privateKey: PrivateKey                                     │
│ - publicKey: PublicKey                                       │
│ - address: Address                                           │
│ - rpc: RpcClient                                            │
│ - txMutex: Mutex                                            │
│ - config: WalletConfig                                       │
│ - logger: Logger                                             │
│ - metrics: RewardMetrics                                     │
├─────────────────────────────────────────────────────────────┤
│ + constructor(rpc, networkId, config, metrics, logger)        │
│ - loadPrivateKey(): PrivateKey                              │
│ - filterMatureUtxos(utxos, currentDaa): Utxo[]             │
│ - buildAndSignTransaction(outputs): PendingTransaction[]    │
│ - submitTransaction(tx): Promise<string>                    │
└─────────────────────────────────────────────────────────────┘
```

---

## Day 3: Core Wallet Operations

### Task 3.1: Error Types

**File:** `src/wallet/domain/errors.ts`

```typescript
/**
 * Base error class for wallet operations.
 */
export class WalletError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly recoverable: boolean = false
  ) {
    super(message);
    this.name = 'WalletError';
  }
}

/**
 * Thrown when wallet has insufficient balance.
 */
export class InsufficientBalanceError extends WalletError {
  constructor(
    public readonly required: bigint,
    public readonly available: bigint
  ) {
    super(
      `Insufficient balance: need ${required} sompi, have ${available} sompi`,
      'INSUFFICIENT_BALANCE',
      false
    );
    this.name = 'InsufficientBalanceError';
  }
}

/**
 * Thrown when private key is invalid or missing.
 */
export class InvalidPrivateKeyError extends WalletError {
  constructor(reason: string) {
    super(
      `Invalid private key: ${reason}`,
      'INVALID_PRIVATE_KEY',
      false
    );
    this.name = 'InvalidPrivateKeyError';
  }
}

/**
 * Thrown when transaction submission fails.
 */
export class TransactionSubmissionError extends WalletError {
  constructor(
    message: string,
    public readonly txId?: string
  ) {
    super(message, 'TRANSACTION_SUBMISSION_FAILED', true);
    this.name = 'TransactionSubmissionError';
  }
}

/**
 * Thrown when RPC connection fails.
 */
export class RpcConnectionError extends WalletError {
  constructor(message: string) {
    super(message, 'RPC_CONNECTION_FAILED', true);
    this.name = 'RpcConnectionError';
  }
}

/**
 * Thrown when no spendable UTXOs are available.
 */
export class NoSpendableUtxosError extends WalletError {
  constructor(reason: string) {
    super(
      `No spendable UTXOs: ${reason}`,
      'NO_SPENDABLE_UTXOS',
      false
    );
    this.name = 'NoSpendableUtxosError';
  }
}
```

---

### Task 3.2: KaspaWalletAdapter - Core Implementation

**File:** `src/wallet/infrastructure/kaspa-wallet.adapter.ts`

```typescript
import { Mutex } from 'async-mutex';
import {
  PrivateKey,
  PublicKey,
  Address,
  RpcClient,
  NetworkId,
} from 'kaspa-wasm';
import * as fs from 'fs';

import type {
  Wallet,
  Utxo,
  TransactionOutput,
  TransactionResult,
  TransactionStatusInfo,
  TransactionStatus,
} from '../domain/wallet.interface';
import type { WalletConfig } from '../../config/schema';
import type { RewardMetrics } from '../../monitoring/reward-metrics';
import type { Logger } from '../../utils/logger';

import {
  WalletError,
  InsufficientBalanceError,
  InvalidPrivateKeyError,
  TransactionSubmissionError,
  RpcConnectionError,
  NoSpendableUtxosError,
} from '../domain/errors';

/**
 * Constants for coinbase maturity.
 * Coinbase UTXOs require 100 DAA score confirmations before spending.
 */
const COINBASE_MATURITY = 100n;

/**
 * Dust threshold in sompi.
 * Outputs below this are considered dust and may be rejected.
 */
const DUST_THRESHOLD = 546n;

/**
 * KaspaWalletAdapter implements the Wallet interface using kaspa-wasm.
 *
 * This is the main wallet implementation for the pool. It handles:
 * - Private key management
 * - UTXO tracking and filtering
 * - Transaction creation, signing, and broadcasting
 * - Transaction status tracking
 *
 * Thread-safety is ensured via mutex for transaction operations.
 */
export class KaspaWalletAdapter implements Wallet {
  private privateKey: PrivateKey | null = null;
  private publicKey: PublicKey | null = null;
  private address: Address | null = null;
  private initialized = false;

  /**
   * Mutex to prevent concurrent transaction submissions.
   * This prevents double-spending the same UTXOs.
   */
  private readonly txMutex = new Mutex();

  constructor(
    private readonly rpc: RpcClient,
    private readonly networkId: NetworkId,
    private readonly config: WalletConfig,
    private readonly metrics: RewardMetrics,
    private readonly logger: Logger
  ) {}

  // ============================================
  // Lifecycle Methods
  // ============================================

  /**
   * Initialize the wallet by loading the private key.
   */
  async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }

    this.logger.info('Initializing wallet...');

    try {
      this.privateKey = this.loadPrivateKey();
      this.publicKey = this.privateKey.toPublicKey();
      this.address = this.publicKey.toAddress(this.networkId);

      this.logger.info('Wallet initialized', {
        address: this.address.toString(),
      });

      // Update initial metrics
      await this.updateMetrics();

      this.initialized = true;
    } catch (error) {
      this.logger.error('Failed to initialize wallet', { error });
      throw error;
    }
  }

  /**
   * Gracefully shutdown the wallet.
   */
  async shutdown(): Promise<void> {
    this.logger.info('Shutting down wallet...');

    // Clear sensitive data
    this.privateKey = null;
    this.publicKey = null;
    this.initialized = false;

    this.logger.info('Wallet shutdown complete');
  }

  /**
   * Check if wallet is healthy and operational.
   */
  async isHealthy(): Promise<boolean> {
    if (!this.initialized) {
      return false;
    }

    try {
      // Try to get balance as a health check
      await this.getBalance();
      return true;
    } catch {
      return false;
    }
  }

  // ============================================
  // WalletReader Methods
  // ============================================

  /**
   * Get the wallet's public address.
   */
  getAddress(): string {
    this.ensureInitialized();
    return this.address!.toString();
  }

  /**
   * Get the wallet's current balance in sompi.
   */
  async getBalance(): Promise<bigint> {
    this.ensureInitialized();

    try {
      const utxos = await this.getSpendableUtxos();
      const balance = utxos.reduce((sum, u) => sum + u.amount, 0n);

      // Update metrics
      this.metrics.walletBalance.set(Number(balance));

      return balance;
    } catch (error) {
      this.logger.error('Failed to get balance', { error });
      throw new RpcConnectionError(`Failed to get balance: ${error}`);
    }
  }

  /**
   * Get all UTXOs for the wallet.
   */
  async getUtxos(): Promise<Utxo[]> {
    this.ensureInitialized();

    try {
      const response = await this.rpc.getUtxosByAddresses({
        addresses: [this.address!.toString()],
      });

      return response.entries.map((entry: any) => this.mapUtxoEntry(entry));
    } catch (error) {
      this.logger.error('Failed to get UTXOs', { error });
      throw new RpcConnectionError(`Failed to get UTXOs: ${error}`);
    }
  }

  /**
   * Get only spendable (mature) UTXOs.
   * Filters out immature coinbase UTXOs.
   */
  async getSpendableUtxos(): Promise<Utxo[]> {
    const allUtxos = await this.getUtxos();

    // Get current DAA score for maturity check
    const serverInfo = await this.rpc.getServerInfo();
    const currentDaaScore = BigInt(serverInfo.virtualDaaScore);

    const spendable = this.filterMatureUtxos(allUtxos, currentDaaScore);

    // Update metrics
    this.metrics.walletUtxoCount.set(spendable.length);

    return spendable;
  }

  // ============================================
  // WalletWriter Methods
  // ============================================

  /**
   * Create, sign, and broadcast a transaction.
   * Uses mutex to prevent concurrent transactions (double-spend prevention).
   */
  async sendTransaction(outputs: TransactionOutput[]): Promise<TransactionResult> {
    this.ensureInitialized();

    // Validate outputs
    this.validateOutputs(outputs);

    // Use mutex to prevent concurrent transactions
    return this.txMutex.runExclusive(async () => {
      try {
        // Check balance
        const balance = await this.getBalance();
        const totalRequired = outputs.reduce((sum, o) => sum + o.amount, 0n);

        if (balance < totalRequired) {
          throw new InsufficientBalanceError(totalRequired, balance);
        }

        // Build, sign, and submit transactions
        const txIds = await this.buildAndSubmitTransaction(outputs);

        // Update metrics
        this.metrics.transactionsSentTotal.inc({ status: 'success' });

        this.logger.info('Transaction(s) sent successfully', {
          txIds,
          outputCount: outputs.length,
          totalAmount: totalRequired.toString(),
        });

        return {
          success: true,
          txId: txIds[txIds.length - 1], // Return last TX ID
          additionalTxIds: txIds.length > 1 ? txIds.slice(0, -1) : undefined,
        };
      } catch (error) {
        this.metrics.transactionsSentTotal.inc({ status: 'failure' });

        if (error instanceof WalletError) {
          this.metrics.transactionFailuresTotal.inc({ reason: error.code });
          throw error;
        }

        this.metrics.transactionFailuresTotal.inc({ reason: 'UNKNOWN' });
        this.logger.error('Transaction failed', { error });

        return {
          success: false,
          error: error instanceof Error ? error.message : String(error),
        };
      }
    });
  }

  /**
   * Send transaction with automatic retry logic.
   */
  async sendTransactionWithRetry(
    outputs: TransactionOutput[],
    maxRetries: number = this.config.maxRetries
  ): Promise<TransactionResult> {
    let lastError: Error | null = null;

    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        const result = await this.sendTransaction(outputs);

        if (result.success) {
          return result;
        }

        // Check if error is recoverable
        if (!this.isRecoverableError(result.error)) {
          return result;
        }

        lastError = new Error(result.error);
      } catch (error) {
        lastError = error as Error;

        // Check if error is recoverable
        if (error instanceof WalletError && !error.recoverable) {
          throw error;
        }
      }

      // Calculate exponential backoff delay
      const delay = this.config.baseRetryDelayMs * Math.pow(2, attempt);

      this.logger.warn(`Transaction failed, retrying in ${delay}ms`, {
        attempt: attempt + 1,
        maxRetries,
        error: lastError?.message,
      });

      await this.sleep(delay);
    }

    // All retries exhausted
    this.metrics.transactionFailuresTotal.inc({ reason: 'MAX_RETRIES_EXCEEDED' });

    return {
      success: false,
      error: `Max retries (${maxRetries}) exceeded. Last error: ${lastError?.message}`,
    };
  }

  // ============================================
  // TransactionTracker Methods
  // ============================================

  /**
   * Get the status of a transaction.
   */
  async getTransactionStatus(txId: string): Promise<TransactionStatusInfo> {
    try {
      // Note: kaspa-wasm RPC may not have getTransaction directly
      // This may need to be implemented via alternative methods
      // For now, assume we can query the transaction

      // Try to get transaction from accepted transactions
      // This is a simplified implementation
      return {
        status: TransactionStatus.PENDING,
        txId,
      };
    } catch (error) {
      this.logger.debug('Transaction not found', { txId, error });
      return {
        status: TransactionStatus.NOT_FOUND,
        txId,
      };
    }
  }

  /**
   * Wait for a transaction to be confirmed.
   */
  async waitForConfirmation(
    txId: string,
    timeoutMs: number = 60000
  ): Promise<boolean> {
    const startTime = Date.now();
    const pollInterval = 2000; // 2 seconds

    while (Date.now() - startTime < timeoutMs) {
      const status = await this.getTransactionStatus(txId);

      if (status.status === TransactionStatus.CONFIRMED) {
        const duration = (Date.now() - startTime) / 1000;
        this.metrics.transactionConfirmationDuration.observe(duration);
        return true;
      }

      if (status.status === TransactionStatus.FAILED) {
        return false;
      }

      await this.sleep(pollInterval);
    }

    // Timeout
    return false;
  }

  // ============================================
  // Private Methods
  // ============================================

  /**
   * Load private key from config.
   */
  private loadPrivateKey(): PrivateKey {
    // Option 1: Direct private key from env (development only!)
    if (this.config.privateKey) {
      this.logger.warn('Using private key from environment variable - NOT RECOMMENDED FOR PRODUCTION');

      try {
        return PrivateKey.fromHex(this.config.privateKey);
      } catch (error) {
        throw new InvalidPrivateKeyError('Invalid hex format');
      }
    }

    // Option 2: Encrypted key file (production)
    if (this.config.privateKeyFile) {
      return this.loadPrivateKeyFromFile(this.config.privateKeyFile);
    }

    throw new InvalidPrivateKeyError('No private key configured');
  }

  /**
   * Load and decrypt private key from file.
   */
  private loadPrivateKeyFromFile(filePath: string): PrivateKey {
    try {
      const content = fs.readFileSync(filePath, 'utf-8').trim();

      // Simple hex format for now
      // TODO: Add encryption support
      return PrivateKey.fromHex(content);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        throw new InvalidPrivateKeyError(`Key file not found: ${filePath}`);
      }
      throw new InvalidPrivateKeyError(`Failed to read key file: ${error}`);
    }
  }

  /**
   * Map RPC UTXO entry to our Utxo interface.
   */
  private mapUtxoEntry(entry: any): Utxo {
    return {
      txId: entry.outpoint.transactionId,
      outputIndex: entry.outpoint.index,
      amount: BigInt(entry.utxoEntry.amount),
      scriptPublicKey: entry.utxoEntry.scriptPublicKey.scriptPublicKey,
      blockDaaScore: BigInt(entry.utxoEntry.blockDaaScore),
      isCoinbase: entry.utxoEntry.isCoinbase,
    };
  }

  /**
   * Filter UTXOs to only include mature (spendable) ones.
   */
  private filterMatureUtxos(utxos: Utxo[], currentDaaScore: bigint): Utxo[] {
    return utxos.filter(utxo => {
      if (utxo.isCoinbase) {
        // Coinbase UTXOs need COINBASE_MATURITY confirmations
        const age = currentDaaScore - utxo.blockDaaScore;
        const isMature = age >= COINBASE_MATURITY;

        if (!isMature) {
          this.logger.debug('Skipping immature coinbase UTXO', {
            txId: utxo.txId,
            age: age.toString(),
            required: COINBASE_MATURITY.toString(),
          });
        }

        return isMature;
      }
      return true;
    });
  }

  /**
   * Validate transaction outputs.
   */
  private validateOutputs(outputs: TransactionOutput[]): void {
    if (outputs.length === 0) {
      throw new WalletError('No outputs provided', 'NO_OUTPUTS', false);
    }

    for (const output of outputs) {
      if (output.amount < DUST_THRESHOLD) {
        this.logger.warn('Output below dust threshold', {
          address: output.address,
          amount: output.amount.toString(),
          threshold: DUST_THRESHOLD.toString(),
        });
      }

      if (output.amount <= 0n) {
        throw new WalletError(
          `Invalid output amount: ${output.amount}`,
          'INVALID_AMOUNT',
          false
        );
      }
    }
  }

  /**
   * Build, sign, and submit transaction(s).
   * Returns array of transaction IDs.
   */
  private async buildAndSubmitTransaction(
    outputs: TransactionOutput[]
  ): Promise<string[]> {
    // Get spendable UTXOs
    const utxos = await this.getSpendableUtxos();

    if (utxos.length === 0) {
      throw new NoSpendableUtxosError('Wallet has no spendable UTXOs');
    }

    // Convert to kaspa-wasm format
    const entries = this.createUtxoEntries(utxos);
    const paymentOutputs = outputs.map(o => ({
      address: o.address,
      amount: o.amount,
    }));

    // Create generator
    const generator = new Generator({
      entries,
      outputs: paymentOutputs,
      changeAddress: this.address!.toString(),
      priorityFee: this.config.priorityFee,
    });

    // Generate, sign, and submit all transactions
    const txIds: string[] = [];

    while (true) {
      const pending = await generator.next();
      if (!pending) break;

      // Sign transaction
      pending.sign([this.privateKey!]);

      // Submit to network
      const result = await this.rpc.submitTransaction({
        transaction: pending.toRpcTransaction(),
      });

      txIds.push(result.transactionId);

      this.logger.debug('Transaction submitted', {
        txId: result.transactionId,
        index: txIds.length,
      });
    }

    if (txIds.length === 0) {
      throw new TransactionSubmissionError('Generator produced no transactions');
    }

    return txIds;
  }

  /**
   * Create UtxoEntries from our Utxo array.
   */
  private createUtxoEntries(utxos: Utxo[]): any {
    // Convert to format expected by Generator
    const entries = utxos.map(utxo => ({
      outpoint: {
        transactionId: utxo.txId,
        index: utxo.outputIndex,
      },
      utxoEntry: {
        amount: utxo.amount,
        scriptPublicKey: {
          scriptPublicKey: utxo.scriptPublicKey,
        },
        blockDaaScore: utxo.blockDaaScore,
        isCoinbase: utxo.isCoinbase,
      },
    }));

    return new UtxoEntries(entries);
  }

  /**
   * Update wallet metrics.
   */
  private async updateMetrics(): Promise<void> {
    try {
      const balance = await this.getBalance();
      this.metrics.walletBalance.set(Number(balance));
    } catch (error) {
      this.logger.warn('Failed to update wallet metrics', { error });
    }
  }

  /**
   * Check if an error is recoverable (worth retrying).
   */
  private isRecoverableError(error?: string): boolean {
    if (!error) return false;

    const recoverablePatterns = [
      'network',
      'timeout',
      'connection',
      'ECONNRESET',
      'ETIMEDOUT',
      'temporarily',
    ];

    const errorLower = error.toLowerCase();
    return recoverablePatterns.some(p => errorLower.includes(p));
  }

  /**
   * Ensure wallet is initialized before operations.
   */
  private ensureInitialized(): void {
    if (!this.initialized) {
      throw new WalletError('Wallet not initialized', 'NOT_INITIALIZED', false);
    }
  }

  /**
   * Sleep helper.
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
```

---

## Day 4: Transaction Building

### Task 4.1: UTXO Selector (Optional Optimization)

**File:** `src/wallet/application/utxo-selector.ts`

```typescript
import type { Utxo } from '../domain/wallet.interface';

/**
 * Strategy for selecting UTXOs for a transaction.
 */
export enum UtxoSelectionStrategy {
  /** Select largest UTXOs first (fewer inputs) */
  LARGEST_FIRST = 'LARGEST_FIRST',

  /** Select smallest UTXOs first (consolidation) */
  SMALLEST_FIRST = 'SMALLEST_FIRST',

  /** Select oldest UTXOs first (FIFO) */
  OLDEST_FIRST = 'OLDEST_FIRST',

  /** Random selection (privacy) */
  RANDOM = 'RANDOM',
}

/**
 * Result of UTXO selection.
 */
export interface UtxoSelectionResult {
  /** Selected UTXOs */
  selected: Utxo[];

  /** Total amount of selected UTXOs */
  totalAmount: bigint;

  /** Change amount (totalAmount - targetAmount) */
  changeAmount: bigint;

  /** Whether target was met */
  success: boolean;
}

/**
 * Selects UTXOs to meet a target amount.
 *
 * Note: kaspa-wasm Generator handles UTXO selection internally,
 * but this can be useful for pre-filtering or custom strategies.
 */
export function selectUtxos(
  utxos: Utxo[],
  targetAmount: bigint,
  strategy: UtxoSelectionStrategy = UtxoSelectionStrategy.LARGEST_FIRST
): UtxoSelectionResult {
  // Sort based on strategy
  const sorted = sortUtxos(utxos, strategy);

  const selected: Utxo[] = [];
  let totalAmount = 0n;

  for (const utxo of sorted) {
    selected.push(utxo);
    totalAmount += utxo.amount;

    if (totalAmount >= targetAmount) {
      break;
    }
  }

  return {
    selected,
    totalAmount,
    changeAmount: totalAmount - targetAmount,
    success: totalAmount >= targetAmount,
  };
}

/**
 * Sort UTXOs based on selection strategy.
 */
function sortUtxos(utxos: Utxo[], strategy: UtxoSelectionStrategy): Utxo[] {
  const copy = [...utxos];

  switch (strategy) {
    case UtxoSelectionStrategy.LARGEST_FIRST:
      // Safe BigInt comparison (Number() can overflow for large values)
      return copy.sort((a, b) => (b.amount > a.amount ? 1 : b.amount < a.amount ? -1 : 0));

    case UtxoSelectionStrategy.SMALLEST_FIRST:
      return copy.sort((a, b) => (a.amount > b.amount ? 1 : a.amount < b.amount ? -1 : 0));

    case UtxoSelectionStrategy.OLDEST_FIRST:
      return copy.sort((a, b) => (a.blockDaaScore > b.blockDaaScore ? 1 : a.blockDaaScore < b.blockDaaScore ? -1 : 0));

    case UtxoSelectionStrategy.RANDOM:
      return shuffleArray(copy);

    default:
      return copy;
  }
}

/**
 * Fisher-Yates shuffle.
 */
function shuffleArray<T>(array: T[]): T[] {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}
```

---

## Day 5: Retry Logic & Error Handling

### Task 5.1: Wallet Service (Orchestration Layer)

**File:** `src/wallet/application/wallet.service.ts`

```typescript
import type { Wallet, TransactionOutput, TransactionResult } from '../domain/wallet.interface';
import type { RewardMetrics } from '../../monitoring/reward-metrics';
import type { Logger } from '../../utils/logger';
import type { WalletConfig } from '../../config/schema';

/**
 * WalletService provides a higher-level interface for wallet operations.
 * It handles business logic like:
 * - Batch size limits
 * - Balance reservations
 * - Payout scheduling
 */
export class WalletService {
  constructor(
    private readonly wallet: Wallet,
    private readonly config: WalletConfig,
    private readonly metrics: RewardMetrics,
    private readonly logger: Logger
  ) {}

  /**
   * Check if the wallet has sufficient balance for a payout.
   * Considers minimum pool balance reservation.
   */
  async canProcessPayout(amount: bigint): Promise<boolean> {
    const balance = await this.wallet.getBalance();
    const availableForPayouts = balance - this.config.minPoolBalance;

    return availableForPayouts >= amount;
  }

  /**
   * Get the maximum amount available for payouts.
   */
  async getAvailableForPayouts(): Promise<bigint> {
    const balance = await this.wallet.getBalance();
    const available = balance - this.config.minPoolBalance;

    return available > 0n ? available : 0n;
  }

  /**
   * Send a batch of payouts, respecting the max outputs limit.
   * Automatically splits into multiple transactions if needed.
   */
  async sendPayoutBatch(
    outputs: TransactionOutput[]
  ): Promise<TransactionResult[]> {
    const results: TransactionResult[] = [];

    // Split into batches based on max outputs per tx
    const batches = this.splitIntoBatches(outputs, this.config.maxOutputsPerTx);

    this.logger.info(`Processing ${batches.length} transaction batches`, {
      totalOutputs: outputs.length,
      maxPerTx: this.config.maxOutputsPerTx,
    });

    for (let i = 0; i < batches.length; i++) {
      const batch = batches[i];

      this.logger.debug(`Processing batch ${i + 1}/${batches.length}`, {
        outputCount: batch.length,
      });

      const result = await this.wallet.sendTransactionWithRetry(batch);
      results.push(result);

      if (!result.success) {
        this.logger.error(`Batch ${i + 1} failed`, {
          error: result.error,
          processedBatches: i + 1,
          totalBatches: batches.length,
        });

        // Continue with remaining batches or stop?
        // For now, continue to process remaining batches
      }
    }

    return results;
  }

  /**
   * Check wallet health status.
   */
  async checkHealth(): Promise<{
    healthy: boolean;
    balance: bigint;
    utxoCount: number;
    availableForPayouts: bigint;
  }> {
    try {
      const balance = await this.wallet.getBalance();
      const utxos = await this.wallet.getSpendableUtxos();
      const available = await this.getAvailableForPayouts();

      return {
        healthy: true,
        balance,
        utxoCount: utxos.length,
        availableForPayouts: available,
      };
    } catch (error) {
      this.logger.error('Wallet health check failed', { error });

      return {
        healthy: false,
        balance: 0n,
        utxoCount: 0,
        availableForPayouts: 0n,
      };
    }
  }

  /**
   * Split outputs into batches.
   */
  private splitIntoBatches(
    outputs: TransactionOutput[],
    batchSize: number
  ): TransactionOutput[][] {
    const batches: TransactionOutput[][] = [];

    for (let i = 0; i < outputs.length; i += batchSize) {
      batches.push(outputs.slice(i, i + batchSize));
    }

    return batches;
  }
}
```

---

## Day 6: Testing

### Task 6.1: Unit Tests

**File:** `test/wallet/kaspa-wallet.adapter.test.ts`

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { KaspaWalletAdapter } from '../../src/wallet/infrastructure/kaspa-wallet.adapter';
import { InsufficientBalanceError, NoSpendableUtxosError } from '../../src/wallet/domain/errors';

describe('KaspaWalletAdapter', () => {
  // Mock RPC client
  const mockRpc = {
    getUtxosByAddresses: vi.fn(),
    getServerInfo: vi.fn(),
    submitTransaction: vi.fn(),
  };

  // Mock config
  const mockConfig = {
    privateKey: 'a'.repeat(64), // Valid hex for testing
    minPoolBalance: 1000000000n,
    maxOutputsPerTx: 50,
    maxRetries: 3,
    baseRetryDelayMs: 100,
    priorityFee: 0n,
  };

  // Mock metrics
  const mockMetrics = {
    walletBalance: { set: vi.fn() },
    walletUtxoCount: { set: vi.fn() },
    transactionsSentTotal: { inc: vi.fn() },
    transactionFailuresTotal: { inc: vi.fn() },
    transactionConfirmationDuration: { observe: vi.fn() },
  };

  // Mock logger
  const mockLogger = {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  };

  let wallet: KaspaWalletAdapter;

  beforeEach(() => {
    vi.clearAllMocks();

    // Setup default mock responses
    mockRpc.getServerInfo.mockResolvedValue({
      virtualDaaScore: '1000',
    });

    mockRpc.getUtxosByAddresses.mockResolvedValue({
      entries: [
        {
          outpoint: { transactionId: 'tx1', index: 0 },
          utxoEntry: {
            amount: '1000000000',
            scriptPublicKey: { scriptPublicKey: 'script1' },
            blockDaaScore: '500',
            isCoinbase: false,
          },
        },
      ],
    });

    wallet = new KaspaWalletAdapter(
      mockRpc as any,
      'testnet-10' as any,
      mockConfig as any,
      mockMetrics as any,
      mockLogger as any
    );
  });

  describe('getBalance', () => {
    it('should return sum of spendable UTXOs', async () => {
      await wallet.initialize();

      const balance = await wallet.getBalance();

      expect(balance).toBe(1000000000n);
    });

    it('should filter immature coinbase UTXOs', async () => {
      mockRpc.getUtxosByAddresses.mockResolvedValue({
        entries: [
          {
            outpoint: { transactionId: 'tx1', index: 0 },
            utxoEntry: {
              amount: '1000000000',
              scriptPublicKey: { scriptPublicKey: 'script1' },
              blockDaaScore: '999', // Only 1 confirmation, needs 100
              isCoinbase: true,
            },
          },
        ],
      });

      await wallet.initialize();

      const balance = await wallet.getBalance();

      expect(balance).toBe(0n); // Immature coinbase not counted
    });
  });

  describe('sendTransaction', () => {
    it('should throw InsufficientBalanceError when balance is too low', async () => {
      await wallet.initialize();

      const outputs = [
        { address: 'addr1', amount: 2000000000n },
      ];

      await expect(wallet.sendTransaction(outputs))
        .rejects
        .toThrow(InsufficientBalanceError);
    });

    it('should throw NoSpendableUtxosError when no UTXOs available', async () => {
      mockRpc.getUtxosByAddresses.mockResolvedValue({ entries: [] });

      await wallet.initialize();

      const outputs = [
        { address: 'addr1', amount: 100n },
      ];

      await expect(wallet.sendTransaction(outputs))
        .rejects
        .toThrow(NoSpendableUtxosError);
    });
  });

  describe('sendTransactionWithRetry', () => {
    it('should retry on recoverable errors', async () => {
      await wallet.initialize();

      // First two calls fail, third succeeds
      mockRpc.submitTransaction
        .mockRejectedValueOnce(new Error('network timeout'))
        .mockRejectedValueOnce(new Error('connection reset'))
        .mockResolvedValueOnce({ transactionId: 'tx123' });

      const outputs = [
        { address: 'addr1', amount: 100000000n },
      ];

      const result = await wallet.sendTransactionWithRetry(outputs);

      expect(result.success).toBe(true);
      expect(result.txId).toBe('tx123');
    });

    it('should not retry on non-recoverable errors', async () => {
      await wallet.initialize();

      const outputs = [
        { address: 'addr1', amount: 2000000000n }, // More than balance
      ];

      await expect(wallet.sendTransactionWithRetry(outputs))
        .rejects
        .toThrow(InsufficientBalanceError);
    });
  });
});
```

---

## Edge Cases & Error Handling

### Summary of Edge Cases

| Edge Case | Handling |
|-----------|----------|
| Insufficient balance | Throw `InsufficientBalanceError`, don't retry |
| No spendable UTXOs | Throw `NoSpendableUtxosError`, check coinbase maturity |
| Immature coinbase | Filter in `getSpendableUtxos()`, log skipped |
| Dust outputs | Warn but allow (kaspa-wasm handles) |
| Network timeout | Retry with exponential backoff |
| RPC disconnection | Retry up to maxRetries |
| Double-spend attempt | Prevented by mutex |
| Invalid private key | Throw `InvalidPrivateKeyError` on init |
| > 50 outputs | Generator splits automatically |

---

## Security Considerations

### Private Key Protection

1. **Never log private keys** - Filtered in logger
2. **Use file-based keys in production** - Not environment variables
3. **Memory clearing** - Clear keys on shutdown
4. **Mutex protection** - Prevent concurrent access

### Transaction Security

1. **Double-spend prevention** - Mutex on transaction creation
2. **Output validation** - Check amounts, addresses
3. **Balance checks** - Before transaction creation
4. **Retry limits** - Prevent infinite loops

### Code Example: Secure Key Loading

```typescript
// DO NOT LOG PRIVATE KEY
private loadPrivateKey(): PrivateKey {
  const key = this.config.privateKey;

  // WRONG: this.logger.info('Loading key', { key });
  // RIGHT:
  this.logger.info('Loading private key...');

  return PrivateKey.fromHex(key);
}
```

---

## Next Phase

Proceed to [03-reward-strategies.md](./03-reward-strategies.md) for Reward Strategies implementation.
