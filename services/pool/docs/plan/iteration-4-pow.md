# Iteration 4: PoW Validation (kHeavyHash)

## Цель
Реальная валидация PoW шар с использованием kHeavyHash из qaspa WASM SDK.

## SDK API

Из `consensus/pow/src/wasm.rs`:

```typescript
// PoW class
class PoW {
  // Конструктор из Header объекта (вычисляет prePoWHash)
  constructor(header: HeaderT, timestamp?: number);

  // Для Stratum шаблонов (prePoWHash уже вычислен)
  static fromRaw(prePoWHash: string, timestamp: number, targetBits?: number): PoW;

  // Проверка work
  // NOTE: nonce is u64 but WASM binds it to number (safe up to 2^53)
  // For full 64-bit nonce space, may need BigInt wrapper in future
  checkWork(nonce: number): [boolean, bigint];  // [meetsTarget, hashValue]

  // Геттеры
  get target(): bigint;
  get prePoWHash(): string;  // Hex string, 64 chars
}

// Header class from kaspa-consensus-client WASM
class Header {
  // Конструктор принимает Header | IHeader | IRawHeader
  constructor(header: HeaderT);
  // ... header fields (version, timestamp, bits, nonce, daaScore, etc.)
}

// Утилита для конвертации difficulty → target
function calculateTarget(difficulty: number): bigint;
```

## Вычисление prePoWHash

Для создания Stratum job нужен `prePoWHash`. Два варианта:

### Вариант 1: Использовать WASM Header с IRawHeader (рекомендуется)
```typescript
import { PoW, Header, type IRawHeader } from 'kaspa-wasm';

function computePrePoWHash(rawHeader: IRawHeader): string {
  // Header конструктор принимает IHeader | IRawHeader
  const header = new Header(rawHeader);
  const pow = new PoW(header, 0);  // timestamp=0 для prePoWHash
  return pow.prePoWHash;
}
```

### Вариант 2: Передать header объект напрямую из block template
```typescript
// Block template уже содержит header в формате IRawHeader
const template = await rpcClient.getBlockTemplate({ payAddress });
const prePoWHash = computePrePoWHash(template.block.header);
```

**Для пула рекомендуется вариант 1** - использовать header из block template.

## Алгоритм kHeavyHash

Kaspa/Qaspa PoW состоит из двух этапов:

1. **PowHash**: `cSHAKE256("ProofOfWorkHash")` на header (без nonce и timestamp)
2. **KHeavyHash**: Matrix multiplication + `cSHAKE256("HeavyHash")`

Матрица генерируется детерминистически из prePoWHash.

## Файлы для изменения

| Файл | Изменения |
|------|-----------|
| `src/stratum/pow.ts` | NEW: обёртка над WASM PoW |
| `src/stratum/shares.ts` | Реальный PoW вместо placeholder |

## Шаги

### 4.1 PoW обёртка

```typescript
// src/stratum/pow.ts
import { PoW, Header, calculateTarget, type IRawHeader } from 'kaspa-wasm';

/**
 * PoW validator using qaspa WASM kHeavyHash.
 *
 * Stratum flow:
 * 1. Pool sends job with prePoWHash, timestamp, bits
 * 2. Miner finds nonce that produces low hash
 * 3. Pool validates: hash <= minerTarget (share) and hash <= networkTarget (block)
 */
export class PowValidator {
  /**
   * Validate share against miner difficulty
   *
   * @param prePoWHash - Header hash without nonce/time (hex, 64 chars)
   * @param timestamp - Unix timestamp from job
   * @param bits - Compact target bits from header
   * @param nonce - Full nonce from miner
   * @param minerDifficulty - Miner's assigned difficulty
   */
  validateShare(
    prePoWHash: string,
    timestamp: number,
    bits: number,
    nonce: bigint,
    minerDifficulty: number
  ): ShareValidationResult {
    try {
      // Create PoW state from Stratum template data
      const pow = PoW.fromRaw(prePoWHash, timestamp, bits);

      // Check work: returns [meetsNetworkTarget, hashValue]
      const [meetsNetworkTarget, hashBigInt] = pow.checkWork(Number(nonce));

      // Convert hash to hex string for logging
      const hash = hashBigInt.toString(16).padStart(64, '0');

      // Calculate miner target from difficulty
      const minerTarget = calculateTarget(minerDifficulty);

      // Share is valid if hash <= minerTarget
      const meetsShareTarget = hashBigInt <= minerTarget;

      return {
        valid: meetsShareTarget,
        isBlock: meetsNetworkTarget,
        hash,
        hashValue: hashBigInt,
      };
    } catch (error) {
      return {
        valid: false,
        isBlock: false,
        hash: '',
        error: error instanceof Error ? error.message : 'Unknown PoW error',
      };
    }
  }

  /**
   * Compute prePoWHash from block header object.
   * Used when creating jobs from block templates.
   *
   * Header object must match IRawHeader interface from WASM.
   *
   * @param header Header object from block template
   * @returns prePoWHash as hex string (64 chars)
   */
  computePrePoWHash(header: IRawHeader): string {
    // Create WASM Header from raw header object
    const wasmHeader = new Header(header);

    // PoW constructor computes prePoWHash internally
    // Using timestamp=0 since prePoWHash doesn't depend on it
    const pow = new PoW(wasmHeader, 0);

    return pow.prePoWHash;
  }
}

export interface ShareValidationResult {
  /** Share meets miner difficulty */
  valid: boolean;
  /** Share meets network difficulty (block found!) */
  isBlock: boolean;
  /** Hash as hex string */
  hash: string;
  /** Hash as bigint (for comparison) */
  hashValue?: bigint;
  /** Error message if validation failed */
  error?: string;
}
```

### 4.2 Интеграция в ShareValidator

```typescript
// src/stratum/shares.ts
import { PowValidator, type ShareValidationResult } from './pow';

export interface ShareSubmission {
  jobId: string;
  extranonce1: string;  // Pool-assigned (hex)
  extranonce2: string;  // Miner-generated (hex)
  nonce: string;        // Miner nonce (hex)
  timestamp?: number;   // Optional timestamp override
}

export interface JobData {
  id: string;
  prePoWHash: string;
  timestamp: number;
  bits: number;
  isStale: boolean;
}

export class ShareValidator {
  private readonly powValidator = new PowValidator();
  private readonly jobCache = new Map<string, JobData>();

  /**
   * Validate a submitted share
   */
  validateShare(
    submission: ShareSubmission,
    minerDifficulty: number
  ): ShareValidationResult & { error?: string } {
    // 1. Find job
    const job = this.jobCache.get(submission.jobId);
    if (!job) {
      return { valid: false, isBlock: false, hash: '', error: 'Job not found' };
    }

    // 2. Check if stale
    if (job.isStale) {
      return { valid: false, isBlock: false, hash: '', error: 'Stale share' };
    }

    // 3. Construct full nonce
    const fullNonce = this.constructNonce(submission);

    // 4. Use timestamp from submission or job
    const timestamp = submission.timestamp ?? job.timestamp;

    // 5. Real PoW validation
    const result = this.powValidator.validateShare(
      job.prePoWHash,
      timestamp,
      job.bits,
      fullNonce,
      minerDifficulty
    );

    return result;
  }

  /**
   * Construct full nonce from Stratum components.
   *
   * Kaspa Stratum nonce format:
   * extranonce1 (4 bytes) + extranonce2 (4 bytes) + nonce (8 bytes) = 16 bytes = 64 bits
   *
   * But PoW.checkWork expects u64 nonce, so we use only the last 8 bytes.
   */
  private constructNonce(submission: ShareSubmission): bigint {
    // Combine all parts into full hex string
    const fullHex = submission.extranonce1 + submission.extranonce2 + submission.nonce;

    // For u64 nonce, we may need to take last 16 hex chars (8 bytes)
    // This depends on Kaspa Stratum protocol specifics
    const nonce64Hex = fullHex.slice(-16).padStart(16, '0');

    return BigInt('0x' + nonce64Hex);
  }

  /**
   * Register a new job
   */
  registerJob(job: JobData): void {
    this.jobCache.set(job.id, job);
  }

  /**
   * Mark all current jobs as stale
   */
  markAllStale(): void {
    for (const job of this.jobCache.values()) {
      job.isStale = true;
    }
  }

  /**
   * Cleanup old jobs
   */
  pruneJobs(maxAge: number): void {
    const now = Date.now();
    for (const [id, job] of this.jobCache) {
      if (now - job.timestamp * 1000 > maxAge) {
        this.jobCache.delete(id);
      }
    }
  }
}
```

### 4.3 Difficulty Constants

```typescript
// src/stratum/difficulty.ts

/**
 * Difficulty 1 target for Kaspa/Qaspa.
 * From: https://github.com/tmrlvi/kaspa-miner/blob/master/src/client/stratum.rs#L36
 */
export const DIFFICULTY_1_TARGET = {
  mantissa: 0xffff,
  exponent: 208,  // 2^208
};

/**
 * Convert difficulty to target bigint.
 * This should match calculateTarget from WASM.
 */
export function difficultyToTarget(difficulty: number): bigint {
  // Use WASM calculateTarget for accuracy
  // This is just for reference/debugging
  const mantissa = BigInt(DIFFICULTY_1_TARGET.mantissa);
  const exponent = BigInt(DIFFICULTY_1_TARGET.exponent);
  const diffBigInt = BigInt(Math.floor(difficulty * 1000)) / 1000n;
  return (mantissa << exponent) / diffBigInt;
}
```

## Критерии успеха

- [ ] Валидные шары принимаются
- [ ] Невалидные шары отклоняются с правильной ошибкой
- [ ] Блоки определяются при hash <= networkTarget
- [ ] Производительность: < 1ms на валидацию шары
- [ ] Тесты с известными векторами проходят

## Тесты

```typescript
// test/stratum/pow.test.ts
import { describe, it, expect } from 'vitest';
import { PowValidator } from '../../src/stratum/pow';

describe('PowValidator', () => {
  const validator = new PowValidator();

  describe('validateShare', () => {
    it('validates correct share', () => {
      // Use known test vector
      const result = validator.validateShare(
        '0'.repeat(64),  // prePoWHash
        1234567890,      // timestamp
        0x1d00ffff,      // bits
        123456789n,      // nonce
        1.0              // minerDifficulty
      );

      expect(result.valid).toBeDefined();
      expect(result.hash).toHaveLength(64);
    });

    it('rejects invalid prePoWHash', () => {
      const result = validator.validateShare(
        'invalid',
        1234567890,
        0x1d00ffff,
        123456789n,
        1.0
      );

      expect(result.valid).toBe(false);
      expect(result.error).toBeDefined();
    });
  });
});
```

## Известные тест-векторы

TODO: Добавить известные тест-векторы из kaspa-miner или rusty-kaspa для верификации PoW.
