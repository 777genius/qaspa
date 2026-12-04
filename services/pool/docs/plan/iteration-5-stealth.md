# Iteration 5: Stealth Addresses

## Цель
Добавить полную поддержку stealth адресов для выплат майнерам с сохранением приватности.

## Scope
- Парсинг stealth адресов (qs1/qstest1)
- Создание stealth outputs для выплат
- Расширение БД для stealth данных
- Payment processor с stealth поддержкой

## Prerequisites
- [x] Iteration 0-4 завершены
- [x] WASM SDK с stealth биндингами (Iteration 1)
- [ ] Понимание stealth протокола Qaspa

---

## Задачи

### 5.1 Stealth Address Parser
**Acceptance Criteria**: Парсинг bech32m stealth адресов

**Файл**: `src/stealth/address.ts`

```typescript
import { bech32m } from '@scure/base';
import logger from '../utils/logger';

export const STEALTH_ADDRESS_SIZE = 64;
export const MAINNET_PREFIX = 'qs';
export const TESTNET_PREFIX = 'qstest';

export interface StealthAddress {
  /** Network prefix (qs or qstest) */
  prefix: 'qs' | 'qstest';
  /** 32-byte scan public key */
  scanPubkey: Uint8Array;
  /** 32-byte spend public key */
  spendPubkey: Uint8Array;
  /** Original bech32m encoded address */
  encoded: string;
}

/**
 * Parse stealth address from bech32m string
 * Format: qs1<bech32m data> or qstest1<bech32m data>
 */
export function parseStealthAddress(address: string): StealthAddress {
  // Determine prefix
  let prefix: 'qs' | 'qstest';
  let hrp: string;

  if (address.toLowerCase().startsWith('qs1')) {
    prefix = 'qs';
    hrp = 'qs';
  } else if (address.toLowerCase().startsWith('qstest1')) {
    prefix = 'qstest';
    hrp = 'qstest';
  } else {
    throw new StealthAddressError('Invalid stealth address prefix');
  }

  try {
    // Decode bech32m
    const decoded = bech32m.decode(address);

    if (decoded.prefix !== hrp) {
      throw new StealthAddressError(`Prefix mismatch: expected ${hrp}`);
    }

    // Convert from 5-bit words to bytes
    const data = bech32m.fromWords(decoded.words);

    if (data.length !== STEALTH_ADDRESS_SIZE) {
      throw new StealthAddressError(
        `Invalid data length: expected ${STEALTH_ADDRESS_SIZE}, got ${data.length}`
      );
    }

    const bytes = new Uint8Array(data);

    return {
      prefix,
      scanPubkey: bytes.slice(0, 32),
      spendPubkey: bytes.slice(32, 64),
      encoded: address,
    };
  } catch (error) {
    if (error instanceof StealthAddressError) {
      throw error;
    }
    throw new StealthAddressError(`Failed to decode: ${error}`);
  }
}

/**
 * Encode stealth address to bech32m
 */
export function encodeStealthAddress(
  prefix: 'qs' | 'qstest',
  scanPubkey: Uint8Array,
  spendPubkey: Uint8Array
): string {
  if (scanPubkey.length !== 32 || spendPubkey.length !== 32) {
    throw new StealthAddressError('Invalid pubkey length');
  }

  const data = new Uint8Array(STEALTH_ADDRESS_SIZE);
  data.set(scanPubkey, 0);
  data.set(spendPubkey, 32);

  const words = bech32m.toWords(data);
  return bech32m.encode(prefix, words);
}

/**
 * Check if string is a valid stealth address
 */
export function isStealthAddress(address: string): boolean {
  try {
    parseStealthAddress(address);
    return true;
  } catch {
    return false;
  }
}

/**
 * Get network from stealth address
 */
export function getStealthAddressNetwork(
  address: StealthAddress
): 'mainnet' | 'testnet' {
  return address.prefix === 'qs' ? 'mainnet' : 'testnet';
}

export class StealthAddressError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StealthAddressError';
  }
}
```

---

### 5.2 Stealth Output Creator
**Acceptance Criteria**: Создание ephemeral outputs для выплат

**Файл**: `src/stealth/output.ts`

```typescript
import { createStealthOutput as wasmCreateStealthOutput } from '../wasm';
import type { StealthAddress } from './address';
import logger from '../utils/logger';

export const STEALTH_SCRIPT_VERSION = 16;

export interface EphemeralOutput {
  /** 33-byte compressed ephemeral public key */
  ephemeralPubkey: Uint8Array;
  /** 1-byte view tag for fast scanning */
  viewTag: number;
  /** 32-byte destination public key */
  destinationPubkey: Uint8Array;
}

export interface StealthOutput {
  /** Amount in sompi */
  amount: bigint;
  /** Script public key for stealth output */
  scriptPublicKey: {
    version: number;
    script: string; // hex encoded
  };
  /** Ephemeral data for tracking */
  ephemeral: EphemeralOutput;
}

/**
 * Create stealth output for payment
 */
export function createStealthOutput(
  stealthAddress: StealthAddress,
  amount: bigint
): StealthOutput {
  // Generate ephemeral output using WASM
  const ephemeral = wasmCreateStealthOutput(stealthAddress);

  // Construct script public key
  // Format: [33B ephemeral_pubkey][1B view_tag][32B destination_pubkey]
  const scriptBytes = new Uint8Array(66);
  scriptBytes.set(ephemeral.ephemeralPubkey, 0);
  scriptBytes[33] = ephemeral.viewTag;
  scriptBytes.set(ephemeral.destinationPubkey, 34);

  const script = Buffer.from(scriptBytes).toString('hex');

  logger.debug({
    viewTag: ephemeral.viewTag,
    destinationPubkey: Buffer.from(ephemeral.destinationPubkey).toString('hex').slice(0, 16) + '...',
  }, 'Created stealth output');

  return {
    amount,
    scriptPublicKey: {
      version: STEALTH_SCRIPT_VERSION,
      script,
    },
    ephemeral,
  };
}

/**
 * Create multiple stealth outputs for batch payments
 */
export function createStealthOutputBatch(
  payments: Array<{ address: StealthAddress; amount: bigint }>
): StealthOutput[] {
  return payments.map(({ address, amount }) =>
    createStealthOutput(address, amount)
  );
}
```

---

### 5.3 Database Schema для Stealth
**Acceptance Criteria**: БД хранит stealth данные

**Файл**: `init.sql` (дополнение)

```sql
-- Existing tables from Katpool...

-- Extend miners_balance for stealth support
ALTER TABLE miners_balance
ADD COLUMN IF NOT EXISTS is_stealth BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS stealth_scan_pubkey BYTEA,
ADD COLUMN IF NOT EXISTS stealth_spend_pubkey BYTEA;

-- Create index for stealth miners
CREATE INDEX IF NOT EXISTS idx_miners_balance_stealth
ON miners_balance(is_stealth) WHERE is_stealth = TRUE;

-- Stealth payouts tracking
CREATE TABLE IF NOT EXISTS stealth_payouts (
  id SERIAL PRIMARY KEY,

  -- Miner info
  miner_id VARCHAR(255) NOT NULL,
  worker_name VARCHAR(255),

  -- Amount
  amount BIGINT NOT NULL,

  -- Stealth output data
  ephemeral_pubkey BYTEA NOT NULL,       -- 33 bytes
  view_tag SMALLINT NOT NULL,            -- 0-255
  destination_pubkey BYTEA NOT NULL,     -- 32 bytes

  -- Transaction info
  transaction_id VARCHAR(255),
  output_index INTEGER,
  block_hash VARCHAR(255),
  block_daa_score BIGINT,

  -- Status
  status VARCHAR(20) DEFAULT 'PENDING',  -- PENDING, CONFIRMED, FAILED
  error_message TEXT,

  -- Timestamps
  created_at TIMESTAMP DEFAULT NOW(),
  confirmed_at TIMESTAMP,

  CONSTRAINT stealth_payouts_status_check
  CHECK (status IN ('PENDING', 'CONFIRMED', 'FAILED'))
);

CREATE INDEX idx_stealth_payouts_miner ON stealth_payouts(miner_id);
CREATE INDEX idx_stealth_payouts_status ON stealth_payouts(status);
CREATE INDEX idx_stealth_payouts_created ON stealth_payouts(created_at);
CREATE INDEX idx_stealth_payouts_tx ON stealth_payouts(transaction_id);

-- Regular payouts (non-stealth)
CREATE TABLE IF NOT EXISTS regular_payouts (
  id SERIAL PRIMARY KEY,
  miner_id VARCHAR(255) NOT NULL,
  worker_name VARCHAR(255),
  address VARCHAR(255) NOT NULL,
  amount BIGINT NOT NULL,
  transaction_id VARCHAR(255),
  status VARCHAR(20) DEFAULT 'PENDING',
  created_at TIMESTAMP DEFAULT NOW(),
  confirmed_at TIMESTAMP
);

CREATE INDEX idx_regular_payouts_miner ON regular_payouts(miner_id);
CREATE INDEX idx_regular_payouts_status ON regular_payouts(status);
```

---

### 5.4 Stealth Repository
**Acceptance Criteria**: CRUD операции для stealth данных

**Файл**: `src/stealth/repository.ts`

```typescript
import { query, getClient } from '../database';
import type { StealthAddress } from './address';
import type { EphemeralOutput } from './output';
import logger from '../utils/logger';

export interface StealthMiner {
  minerId: string;
  workerName: string;
  stealthAddress: StealthAddress;
  balance: bigint;
  totalPaid: bigint;
  createdAt: Date;
}

export interface StealthPayoutRecord {
  id: number;
  minerId: string;
  amount: bigint;
  ephemeralPubkey: Buffer;
  viewTag: number;
  destinationPubkey: Buffer;
  transactionId: string | null;
  status: 'PENDING' | 'CONFIRMED' | 'FAILED';
  createdAt: Date;
  confirmedAt: Date | null;
}

/**
 * Register or update stealth miner
 */
export async function upsertStealthMiner(
  minerId: string,
  workerName: string,
  stealthAddress: StealthAddress
): Promise<void> {
  await query(
    `INSERT INTO miners_balance (miner_id, worker_name, balance, is_stealth, stealth_scan_pubkey, stealth_spend_pubkey)
     VALUES ($1, $2, 0, TRUE, $3, $4)
     ON CONFLICT (miner_id) DO UPDATE SET
       worker_name = EXCLUDED.worker_name,
       is_stealth = TRUE,
       stealth_scan_pubkey = EXCLUDED.stealth_scan_pubkey,
       stealth_spend_pubkey = EXCLUDED.stealth_spend_pubkey`,
    [
      minerId,
      workerName,
      Buffer.from(stealthAddress.scanPubkey),
      Buffer.from(stealthAddress.spendPubkey),
    ]
  );
}

/**
 * Get stealth miners with pending balance
 */
export async function getStealthMinersWithBalance(
  minBalance: bigint
): Promise<StealthMiner[]> {
  const rows = await query<any>(
    `SELECT miner_id, worker_name, balance, total_paid,
            stealth_scan_pubkey, stealth_spend_pubkey, created_at
     FROM miners_balance
     WHERE is_stealth = TRUE AND balance >= $1
     ORDER BY balance DESC`,
    [minBalance.toString()]
  );

  return rows.map((row) => ({
    minerId: row.miner_id,
    workerName: row.worker_name,
    stealthAddress: {
      prefix: 'qs' as const, // TODO: determine from network
      scanPubkey: new Uint8Array(row.stealth_scan_pubkey),
      spendPubkey: new Uint8Array(row.stealth_spend_pubkey),
      encoded: '', // Reconstruct if needed
    },
    balance: BigInt(row.balance),
    totalPaid: BigInt(row.total_paid || 0),
    createdAt: row.created_at,
  }));
}

/**
 * Create stealth payout record
 */
export async function createStealthPayout(
  minerId: string,
  workerName: string,
  amount: bigint,
  ephemeral: EphemeralOutput
): Promise<number> {
  const rows = await query<{ id: number }>(
    `INSERT INTO stealth_payouts
     (miner_id, worker_name, amount, ephemeral_pubkey, view_tag, destination_pubkey)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id`,
    [
      minerId,
      workerName,
      amount.toString(),
      Buffer.from(ephemeral.ephemeralPubkey),
      ephemeral.viewTag,
      Buffer.from(ephemeral.destinationPubkey),
    ]
  );

  return rows[0].id;
}

/**
 * Confirm stealth payout
 */
export async function confirmStealthPayout(
  payoutId: number,
  transactionId: string,
  outputIndex: number,
  blockHash: string,
  blockDaaScore: bigint
): Promise<void> {
  const client = await getClient();

  try {
    await client.query('BEGIN');

    // Update payout status
    await client.query(
      `UPDATE stealth_payouts SET
         status = 'CONFIRMED',
         transaction_id = $2,
         output_index = $3,
         block_hash = $4,
         block_daa_score = $5,
         confirmed_at = NOW()
       WHERE id = $1`,
      [payoutId, transactionId, outputIndex, blockHash, blockDaaScore.toString()]
    );

    // Get payout details
    const result = await client.query(
      'SELECT miner_id, amount FROM stealth_payouts WHERE id = $1',
      [payoutId]
    );

    const { miner_id, amount } = result.rows[0];

    // Update miner balance
    await client.query(
      `UPDATE miners_balance SET
         balance = balance - $2,
         total_paid = total_paid + $2
       WHERE miner_id = $1`,
      [miner_id, amount]
    );

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Get pending stealth payouts
 */
export async function getPendingStealthPayouts(): Promise<StealthPayoutRecord[]> {
  const rows = await query<any>(
    `SELECT * FROM stealth_payouts WHERE status = 'PENDING' ORDER BY created_at`
  );

  return rows.map((row) => ({
    id: row.id,
    minerId: row.miner_id,
    amount: BigInt(row.amount),
    ephemeralPubkey: row.ephemeral_pubkey,
    viewTag: row.view_tag,
    destinationPubkey: row.destination_pubkey,
    transactionId: row.transaction_id,
    status: row.status,
    createdAt: row.created_at,
    confirmedAt: row.confirmed_at,
  }));
}
```

---

### 5.5 Network Validation для Stealth адресов
**Acceptance Criteria**: Валидация соответствия сети адреса и конфигурации пула

**Файл**: `src/stealth/validation.ts`

```typescript
import type { StealthAddress } from './address';
import { parseStealthAddress, isStealthAddress } from './address';
import logger from '../utils/logger';

export type NetworkType = 'mainnet' | 'testnet' | 'devnet';

/**
 * Get expected stealth prefix for network
 */
export function getStealthPrefixForNetwork(network: NetworkType): 'qs' | 'qstest' {
  switch (network) {
    case 'mainnet':
      return 'qs';
    case 'testnet':
    case 'devnet':
      return 'qstest';
  }
}

/**
 * Validate stealth address matches expected network
 */
export function validateStealthAddressNetwork(
  address: string,
  expectedNetwork: NetworkType
): ValidationResult {
  if (!isStealthAddress(address)) {
    return {
      isValid: false,
      error: 'Not a stealth address',
    };
  }

  try {
    const parsed = parseStealthAddress(address);
    const expectedPrefix = getStealthPrefixForNetwork(expectedNetwork);

    if (parsed.prefix !== expectedPrefix) {
      return {
        isValid: false,
        error: `Network mismatch: expected ${expectedPrefix} for ${expectedNetwork}, got ${parsed.prefix}`,
        actualNetwork: parsed.prefix === 'qs' ? 'mainnet' : 'testnet',
        expectedNetwork,
      };
    }

    return {
      isValid: true,
      stealthAddress: parsed,
    };
  } catch (error) {
    return {
      isValid: false,
      error: `Invalid stealth address: ${(error as Error).message}`,
    };
  }
}

export interface ValidationResult {
  isValid: boolean;
  error?: string;
  stealthAddress?: StealthAddress;
  actualNetwork?: NetworkType;
  expectedNetwork?: NetworkType;
}

/**
 * Validate miner address for authorization
 * Returns validated address or throws error
 */
export function validateMinerAddress(
  address: string,
  poolNetwork: NetworkType
): { type: 'stealth' | 'regular'; stealthAddress?: StealthAddress } {
  if (isStealthAddress(address)) {
    const validation = validateStealthAddressNetwork(address, poolNetwork);

    if (!validation.isValid) {
      throw new MinerAddressError(validation.error!);
    }

    return {
      type: 'stealth',
      stealthAddress: validation.stealthAddress,
    };
  }

  // Regular address validation
  const expectedPrefixes: Record<NetworkType, string[]> = {
    mainnet: ['qaspa:'],
    testnet: ['qtest:'],
    devnet: ['qdev:'],
  };

  const validPrefixes = expectedPrefixes[poolNetwork];
  const hasValidPrefix = validPrefixes.some((prefix) =>
    address.toLowerCase().startsWith(prefix)
  );

  if (!hasValidPrefix) {
    throw new MinerAddressError(
      `Invalid address for ${poolNetwork}: expected prefix ${validPrefixes.join(' or ')}`
    );
  }

  return { type: 'regular' };
}

export class MinerAddressError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MinerAddressError';
  }
}
```

---

### 5.6 Payment Processor с Batch Optimization
**Acceptance Criteria**: Выплаты на stealth и обычные адреса с оптимизацией

**Файл**: `src/treasury/payout.ts`

```typescript
import type { NetworkAdapter, TransactionOutput } from '../network/types';
import type { Config } from '../config';
import { createStealthOutput } from '../stealth/output';
import {
  getStealthMinersWithBalance,
  createStealthPayout,
  confirmStealthPayout,
} from '../stealth/repository';
import logger from '../utils/logger';

export interface PayoutConfig {
  minPayoutAmount: bigint;
  maxOutputsPerTx: number;
  payoutIntervalMs: number;
}

export class PayoutProcessor {
  private isProcessing = false;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly network: NetworkAdapter,
    private readonly config: Config,
    private readonly payoutConfig: PayoutConfig
  ) {}

  /**
   * Start periodic payout processing
   */
  start(): void {
    this.timer = setInterval(
      () => this.processPayouts(),
      this.payoutConfig.payoutIntervalMs
    );
    logger.info('Payout processor started');
  }

  /**
   * Stop payout processing
   */
  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  /**
   * Process pending payouts
   */
  async processPayouts(): Promise<void> {
    if (this.isProcessing) {
      logger.debug('Payout processing already in progress');
      return;
    }

    this.isProcessing = true;

    try {
      // Get miners with sufficient balance
      const stealthMiners = await getStealthMinersWithBalance(
        this.payoutConfig.minPayoutAmount
      );

      if (stealthMiners.length === 0) {
        return;
      }

      logger.info({ count: stealthMiners.length }, 'Processing stealth payouts');

      // Create outputs and payout records
      const outputs: TransactionOutput[] = [];
      const payoutRecords: Array<{ payoutId: number; outputIndex: number }> = [];

      for (const miner of stealthMiners.slice(0, this.payoutConfig.maxOutputsPerTx)) {
        const stealthOutput = createStealthOutput(
          miner.stealthAddress,
          miner.balance
        );

        // Create payout record
        const payoutId = await createStealthPayout(
          miner.minerId,
          miner.workerName,
          miner.balance,
          stealthOutput.ephemeral
        );

        outputs.push({
          amount: stealthOutput.amount,
          scriptPublicKey: stealthOutput.scriptPublicKey,
        });

        payoutRecords.push({
          payoutId,
          outputIndex: outputs.length - 1,
        });
      }

      // Create and broadcast transaction
      const txResult = await this.createAndBroadcastTransaction(outputs);

      if (txResult.success) {
        // Confirm payouts
        for (const record of payoutRecords) {
          await confirmStealthPayout(
            record.payoutId,
            txResult.transactionId!,
            record.outputIndex,
            '', // Block hash will be updated when confirmed
            0n
          );
        }

        logger.info({
          txId: txResult.transactionId,
          outputCount: outputs.length,
        }, 'Stealth payouts confirmed');
      } else {
        logger.error({ error: txResult.error }, 'Payout transaction failed');
      }
    } catch (error) {
      logger.error({ error }, 'Payout processing error');
    } finally {
      this.isProcessing = false;
    }
  }

  private async createAndBroadcastTransaction(
    outputs: TransactionOutput[]
  ): Promise<{ success: boolean; transactionId?: string; error?: string }> {
    // TODO: Implement transaction creation and broadcasting
    // This requires wallet functionality
    logger.warn('Transaction broadcasting not implemented');
    return { success: false, error: 'Not implemented' };
  }
}

/**
 * Batch optimization utilities
 */
export class PayoutBatcher {
  /**
   * Group payouts by optimal transaction size
   * Considers: max outputs per tx, network fees, confirmation time
   */
  static groupPayouts(
    payouts: Array<{ minerId: string; amount: bigint }>,
    config: BatchConfig
  ): PayoutBatch[] {
    const batches: PayoutBatch[] = [];

    // Sort by amount descending (prioritize larger payouts)
    const sorted = [...payouts].sort((a, b) =>
      a.amount > b.amount ? -1 : 1
    );

    let currentBatch: PayoutBatch = {
      payouts: [],
      totalAmount: 0n,
      estimatedFee: 0n,
    };

    for (const payout of sorted) {
      // Check if adding this payout exceeds limits
      const newOutputCount = currentBatch.payouts.length + 1;
      const newTotalAmount = currentBatch.totalAmount + payout.amount;

      const wouldExceedOutputs = newOutputCount > config.maxOutputsPerTx;
      const wouldExceedAmount = newTotalAmount > config.maxAmountPerTx;

      if (wouldExceedOutputs || wouldExceedAmount) {
        // Start new batch if current has payouts
        if (currentBatch.payouts.length > 0) {
          currentBatch.estimatedFee = this.estimateFee(currentBatch, config);
          batches.push(currentBatch);
        }

        currentBatch = {
          payouts: [],
          totalAmount: 0n,
          estimatedFee: 0n,
        };
      }

      currentBatch.payouts.push(payout);
      currentBatch.totalAmount += payout.amount;
    }

    // Don't forget last batch
    if (currentBatch.payouts.length > 0) {
      currentBatch.estimatedFee = this.estimateFee(currentBatch, config);
      batches.push(currentBatch);
    }

    return batches;
  }

  /**
   * Estimate fee for a batch
   */
  private static estimateFee(batch: PayoutBatch, config: BatchConfig): bigint {
    // Base fee + per-output fee
    const outputFee = BigInt(batch.payouts.length) * config.feePerOutput;
    return config.baseFee + outputFee;
  }

  /**
   * Calculate optimal batch size for given hashrate
   * Higher hashrate = larger batches (more frequent payouts)
   */
  static getOptimalBatchSize(
    poolHashrate: number,
    avgBlockReward: bigint
  ): number {
    // Rough estimate: aim for 1 batch per ~10 blocks
    // This balances transaction fees vs payout frequency
    const blocksPerHour = (poolHashrate / 1e12) * 10; // Very rough estimate
    const targetBatchesPerHour = Math.max(1, blocksPerHour / 10);

    return Math.min(100, Math.max(10, Math.floor(100 / targetBatchesPerHour)));
  }
}

export interface BatchConfig {
  maxOutputsPerTx: number;
  maxAmountPerTx: bigint;
  baseFee: bigint;
  feePerOutput: bigint;
}

export interface PayoutBatch {
  payouts: Array<{ minerId: string; amount: bigint }>;
  totalAmount: bigint;
  estimatedFee: bigint;
}
```

---

### 5.6 Интеграция в Stratum
**Acceptance Criteria**: Stratum сохраняет stealth адреса майнеров

**Файл**: `src/stratum/connection.ts` (обновление)

```typescript
import { parseStealthAddress, isStealthAddress } from '../stealth/address';
import { upsertStealthMiner } from '../stealth/repository';

// В handleAuthorize:
private async handleAuthorize(message: StratumMessage): Promise<void> {
  const [workerString, password] = message.params as [string, string];

  const { workerName, address } = this.parseWorkerString(workerString);

  if (isStealthAddress(address)) {
    try {
      const stealthAddr = parseStealthAddress(address);
      this.stealthAddress = stealthAddr;

      // Save to database
      await upsertStealthMiner(
        address, // Use address as miner_id
        workerName,
        stealthAddr
      );

      logger.info({
        workerName,
        stealthAddress: address.slice(0, 20) + '...',
      }, 'Stealth miner registered');
    } catch (error) {
      logger.error({ error, address }, 'Failed to parse stealth address');
      this.sendError(message.id, 20, 'Invalid stealth address');
      return;
    }
  }

  // ... rest of authorize logic
}
```

---

## Definition of Done

- [ ] Stealth адреса парсятся (bech32m)
- [ ] Stealth outputs создаются через WASM
- [ ] Network validation: проверка соответствия сети адреса
- [ ] Отклонение mainnet адресов в testnet режиме (и наоборот)
- [ ] БД схема расширена для stealth
- [ ] Репозиторий CRUD операций работает
- [ ] Payment processor создаёт stealth транзакции
- [ ] Batch optimization: группировка выплат
- [ ] Batch optimization: оценка комиссий
- [ ] Stratum сохраняет stealth майнеров
- [ ] Unit тесты для stealth модуля
- [ ] Unit тесты для network validation
- [ ] Integration тесты с реальными адресами

---

## Тестирование

```typescript
// src/stealth/address.test.ts
import { describe, it, expect } from 'bun:test';
import { parseStealthAddress, encodeStealthAddress, isStealthAddress } from './address';

describe('Stealth Address', () => {
  it('should parse valid mainnet address', () => {
    const encoded = 'qs1...'; // Valid test address
    const parsed = parseStealthAddress(encoded);
    expect(parsed.prefix).toBe('qs');
    expect(parsed.scanPubkey.length).toBe(32);
    expect(parsed.spendPubkey.length).toBe(32);
  });

  it('should round-trip encode/decode', () => {
    const scanKey = new Uint8Array(32).fill(1);
    const spendKey = new Uint8Array(32).fill(2);

    const encoded = encodeStealthAddress('qs', scanKey, spendKey);
    const decoded = parseStealthAddress(encoded);

    expect(decoded.scanPubkey).toEqual(scanKey);
    expect(decoded.spendPubkey).toEqual(spendKey);
  });
});
```

---

## Критические файлы Qaspa

| Файл | Назначение |
|------|------------|
| `/crypto/stealth/src/lib.rs` | Stealth API |
| `/crypto/stealth/src/keys.rs` | StealthAddress структура |
| `/crypto/stealth/src/sender.rs` | generate_ephemeral_output() |

---

## Следующая итерация
После завершения → [Iteration 6: Docker & DevNet](./iteration-6-docker.md)
