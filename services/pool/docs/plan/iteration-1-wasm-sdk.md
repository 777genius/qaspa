# Iteration 1: WASM SDK

## Цель
Собрать rusty-qaspa WASM SDK с поддержкой stealth addresses для использования в пуле.

## Scope
- Добавление stealth биндингов в WASM
- Сборка SDK для Node.js
- Интеграция SDK в проект пула
- Базовые тесты SDK

## Prerequisites
- [x] Iteration 0 завершена
- [ ] Rust toolchain установлен (`rustup`)
- [ ] wasm-pack установлен
- [ ] wasm32-unknown-unknown target добавлен

---

## Задачи

### 1.1 Проверка текущего состояния WASM
**Acceptance Criteria**: Понимаем какие модули уже экспортируются

```bash
# Проверить текущий Cargo.toml
cat /Users/belief/dev/projects/qaspa/wasm/Cargo.toml

# Проверить текущий build script
cat /Users/belief/dev/projects/qaspa/wasm/build-node
```

**Ожидаемые модули в SDK**:
- `kaspa-consensus-core` - блоки, транзакции
- `kaspa-pow` - proof of work
- `kaspa-wrpc-client` - WebSocket RPC клиент
- `kaspa-addresses` - адреса

---

### 1.2 Добавление kaspa-stealth в WASM
**Acceptance Criteria**: Stealth модуль экспортируется в WASM

**Файл**: `/Users/belief/dev/projects/qaspa/wasm/Cargo.toml`

```toml
[dependencies]
# ... existing deps ...
kaspa-stealth.workspace = true
serde = { version = "1.0", features = ["derive"] }
serde-wasm-bindgen = "0.6"
hex = "0.4"
```

**Примечание**: Проверить существующие зависимости в wasm/Cargo.toml перед добавлением - некоторые уже могут быть подключены.

**Файл**: `/Users/belief/dev/projects/qaspa/wasm/src/lib.rs`

```rust
// Добавить экспорт stealth
pub mod stealth;
pub use stealth::*;
```

---

### 1.3 Создание stealth WASM биндингов
**Acceptance Criteria**: JS может парсить и создавать stealth адреса

**Файл**: `/Users/belief/dev/projects/qaspa/wasm/src/stealth.rs`

```rust
use kaspa_stealth::{StealthAddress, EphemeralOutput};
use wasm_bindgen::prelude::*;
use js_sys::Uint8Array;

/// Stealth address size in bytes (scan_pubkey + spend_pubkey)
pub const STEALTH_ADDRESS_SIZE: usize = 64;

/// Parse a stealth address from hex string
#[wasm_bindgen]
pub fn parse_stealth_address_hex(hex: &str) -> Result<JsValue, JsError> {
    let bytes = hex::decode(hex)
        .map_err(|e| JsError::new(&format!("Invalid hex: {}", e)))?;

    if bytes.len() != STEALTH_ADDRESS_SIZE {
        return Err(JsError::new(&format!(
            "Invalid stealth address size: expected {}, got {}",
            STEALTH_ADDRESS_SIZE, bytes.len()
        )));
    }

    Ok(serde_wasm_bindgen::to_value(&StealthAddressJS {
        scan_pubkey: bytes[0..32].to_vec(),
        spend_pubkey: bytes[32..64].to_vec(),
    })?)
}

/// Stealth address structure for JS
#[derive(serde::Serialize, serde::Deserialize)]
pub struct StealthAddressJS {
    pub scan_pubkey: Vec<u8>,
    pub spend_pubkey: Vec<u8>,
}

/// Create ephemeral output for stealth payment
#[wasm_bindgen]
pub fn create_stealth_output(
    scan_pubkey: &Uint8Array,
    spend_pubkey: &Uint8Array,
) -> Result<JsValue, JsError> {
    let scan_key: [u8; 32] = scan_pubkey.to_vec()
        .try_into()
        .map_err(|_| JsError::new("Invalid scan_pubkey size"))?;

    let spend_key: [u8; 32] = spend_pubkey.to_vec()
        .try_into()
        .map_err(|_| JsError::new("Invalid spend_pubkey size"))?;

    // Create stealth address
    let stealth_addr = StealthAddress::new(scan_key.into(), spend_key.into());

    // Generate ephemeral output
    let ephemeral = stealth_addr.generate_ephemeral_output();

    Ok(serde_wasm_bindgen::to_value(&EphemeralOutputJS {
        ephemeral_pubkey: ephemeral.ephemeral_pubkey.to_vec(),
        view_tag: ephemeral.view_tag,
        destination_pubkey: ephemeral.destination_pubkey.to_vec(),
    })?)
}

/// Ephemeral output for JS
#[derive(serde::Serialize, serde::Deserialize)]
pub struct EphemeralOutputJS {
    pub ephemeral_pubkey: Vec<u8>,  // 33 bytes (compressed)
    pub view_tag: u8,
    pub destination_pubkey: Vec<u8>, // 32 bytes
}

/// Validate stealth address format
#[wasm_bindgen]
pub fn is_valid_stealth_address(hex: &str) -> bool {
    parse_stealth_address_hex(hex).is_ok()
}
```

---

### 1.4 Сборка WASM SDK
**Acceptance Criteria**: SDK собирается без ошибок

```bash
cd /Users/belief/dev/projects/qaspa/wasm

# Установка wasm-pack если не установлен
cargo install wasm-pack

# Добавление target
rustup target add wasm32-unknown-unknown

# Сборка для Node.js
./build-node

# Или напрямую
wasm-pack build --target nodejs --out-dir nodejs/kaspa
```

**Ожидаемый output**:
```
nodejs/
├── kaspa/
│   ├── kaspa_wasm.js
│   ├── kaspa_wasm_bg.wasm
│   ├── kaspa_wasm.d.ts
│   └── package.json
```

---

### 1.5 Копирование SDK в проект пула
**Acceptance Criteria**: SDK доступен в qaspa-pool

```bash
# Создать папку wasm в проекте пула
mkdir -p /Users/belief/dev/projects/qaspa/services/pool/wasm

# Копировать собранный SDK
cp -r /Users/belief/dev/projects/qaspa/wasm/nodejs/kaspa \
      /Users/belief/dev/projects/qaspa/services/pool/wasm/
```

**Обновить package.json пула**:
```json
{
  "dependencies": {
    "kaspa-wasm": "file:./wasm/kaspa"
  }
}
```

---

### 1.6 TypeScript типы для SDK
**Acceptance Criteria**: Типы покрывают stealth функции

**Файл**: `src/types/wasm.ts`

```typescript
/**
 * Stealth address parsed from hex
 */
export interface StealthAddress {
  /** 32 bytes scan public key */
  scan_pubkey: Uint8Array;
  /** 32 bytes spend public key */
  spend_pubkey: Uint8Array;
}

/**
 * Ephemeral output for stealth payment
 */
export interface EphemeralOutput {
  /** 33 bytes compressed ephemeral public key */
  ephemeral_pubkey: Uint8Array;
  /** View tag for fast scanning (1 byte) */
  view_tag: number;
  /** 32 bytes destination public key */
  destination_pubkey: Uint8Array;
}

/**
 * RPC Block Template
 */
export interface RpcBlockTemplate {
  block: RpcBlock;
  is_synced: boolean;
}

/**
 * RPC Block
 */
export interface RpcBlock {
  header: RpcHeader;
  transactions: RpcTransaction[];
}

/**
 * RPC Header
 */
export interface RpcHeader {
  version: number;
  parents_by_level: string[][];
  hash_merkle_root: string;
  accepted_id_merkle_root: string;
  utxo_commitment: string;
  timestamp: bigint;
  bits: number;
  nonce: bigint;
  daa_score: bigint;
  blue_work: string;
  blue_score: bigint;
  pruning_point: string;
}

/**
 * RPC Transaction - ВАЖНО: mass поле для Crescendo!
 */
export interface RpcTransaction {
  version: number;
  inputs: RpcTransactionInput[];
  outputs: RpcTransactionOutput[];
  lock_time: bigint;
  subnetwork_id: string;
  gas: bigint;
  payload: string;
  /** КРИТИЧНО: не терять при submit! */
  mass: bigint;
}
```

---

### 1.7 Wrapper модуль для SDK
**Acceptance Criteria**: Удобный TypeScript API над WASM

**Файл**: `src/wasm/index.ts`

```typescript
import * as kaspaWasm from 'kaspa-wasm';
import { bech32m } from '@scure/base';
import type { StealthAddress, EphemeralOutput } from '../types/wasm';

export const STEALTH_ADDRESS_SIZE = 64;

/**
 * Initialize WASM module
 * Must be called before using any WASM functions
 */
export async function initWasm(): Promise<void> {
  // WASM modules may need initialization
  if (typeof kaspaWasm.init === 'function') {
    await kaspaWasm.init();
  }
}

/**
 * Parse stealth address from bech32m string
 * @param address Stealth address (qs1... or qstest1...)
 * @returns Parsed stealth address
 */
export function parseStealthAddress(address: string): StealthAddress {
  // Determine prefix
  const isTestnet = address.toLowerCase().startsWith('qstest1');
  const hrp = isTestnet ? 'qstest' : 'qs';

  // Decode bech32m
  const decoded = bech32m.decode(address);
  if (decoded.prefix !== hrp) {
    throw new Error(`Invalid prefix: expected ${hrp}, got ${decoded.prefix}`);
  }

  // Convert from 5-bit words to bytes
  const data = bech32m.fromWords(decoded.words);
  if (data.length !== STEALTH_ADDRESS_SIZE) {
    throw new Error(`Invalid data length: expected ${STEALTH_ADDRESS_SIZE}, got ${data.length}`);
  }

  const bytes = new Uint8Array(data);
  return {
    scan_pubkey: bytes.slice(0, 32),
    spend_pubkey: bytes.slice(32, 64),
  };
}

/**
 * Create ephemeral output for stealth payment
 * @param stealthAddr Parsed stealth address
 * @returns Ephemeral output with view tag
 */
export function createStealthOutput(stealthAddr: StealthAddress): EphemeralOutput {
  return kaspaWasm.create_stealth_output(
    new Uint8Array(stealthAddr.scan_pubkey),
    new Uint8Array(stealthAddr.spend_pubkey)
  );
}

/**
 * Check if string looks like a stealth address (quick prefix check)
 */
export function isStealthAddress(address: string): boolean {
  return address.startsWith('qs1') || address.startsWith('qstest1');
}

/**
 * Validation result with error details
 */
export interface StealthValidationResult {
  isValid: boolean;
  network?: 'mainnet' | 'testnet';
  error?: string;
}

/**
 * Validate stealth address with full bech32m and structure checks
 * @param address Stealth address to validate
 * @param expectedNetwork Optional expected network (mainnet/testnet)
 * @returns Validation result with error details if invalid
 */
export function validateStealthAddress(
  address: string,
  expectedNetwork?: 'mainnet' | 'testnet'
): StealthValidationResult {
  // Quick prefix check
  const isTestnet = address.toLowerCase().startsWith('qstest1');
  const isMainnet = address.toLowerCase().startsWith('qs1') && !isTestnet;

  if (!isMainnet && !isTestnet) {
    return {
      isValid: false,
      error: 'Invalid prefix: must start with qs1 (mainnet) or qstest1 (testnet)',
    };
  }

  const network = isTestnet ? 'testnet' : 'mainnet';
  const hrp = isTestnet ? 'qstest' : 'qs';

  // Check expected network
  if (expectedNetwork && network !== expectedNetwork) {
    return {
      isValid: false,
      network,
      error: `Network mismatch: expected ${expectedNetwork}, got ${network}`,
    };
  }

  // Try to decode bech32m
  try {
    const decoded = bech32m.decode(address);

    if (decoded.prefix !== hrp) {
      return {
        isValid: false,
        network,
        error: `Prefix mismatch: expected ${hrp}, got ${decoded.prefix}`,
      };
    }

    // Convert from 5-bit words to bytes
    const data = bech32m.fromWords(decoded.words);

    if (data.length !== STEALTH_ADDRESS_SIZE) {
      return {
        isValid: false,
        network,
        error: `Invalid data length: expected ${STEALTH_ADDRESS_SIZE} bytes, got ${data.length}`,
      };
    }

    // Validate public keys are not zero
    const bytes = new Uint8Array(data);
    const scanPubkey = bytes.slice(0, 32);
    const spendPubkey = bytes.slice(32, 64);

    if (scanPubkey.every((b) => b === 0)) {
      return {
        isValid: false,
        network,
        error: 'Invalid scan pubkey: all zeros',
      };
    }

    if (spendPubkey.every((b) => b === 0)) {
      return {
        isValid: false,
        network,
        error: 'Invalid spend pubkey: all zeros',
      };
    }

    return { isValid: true, network };
  } catch (error) {
    return {
      isValid: false,
      network,
      error: `Bech32m decode error: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

/**
 * Try to parse stealth address, returning null if invalid
 */
export function tryParseStealthAddress(address: string): StealthAddress | null {
  const validation = validateStealthAddress(address);
  if (!validation.isValid) {
    return null;
  }
  try {
    return parseStealthAddress(address);
  } catch {
    return null;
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
    throw new Error('Invalid pubkey length');
  }

  const data = new Uint8Array(STEALTH_ADDRESS_SIZE);
  data.set(scanPubkey, 0);
  data.set(spendPubkey, 32);

  const words = bech32m.toWords(data);
  return bech32m.encode(prefix, words);
}

export { kaspaWasm };
```

---

### 1.8 Unit тесты для WASM
**Acceptance Criteria**: Базовые тесты проходят

**Файл**: `src/wasm/index.test.ts`

```typescript
import { describe, it, expect, beforeAll } from 'bun:test';
import {
  initWasm,
  isStealthAddress,
  parseStealthAddress,
  encodeStealthAddress,
  validateStealthAddress,
  tryParseStealthAddress,
  STEALTH_ADDRESS_SIZE
} from './index';

describe('WASM SDK', () => {
  beforeAll(async () => {
    await initWasm();
  });

  describe('isStealthAddress', () => {
    it('should return true for qs1 prefix', () => {
      expect(isStealthAddress('qs1qpzry9x8gf2tvdw0s3jn54khce6mua7l')).toBe(true);
    });

    it('should return true for qstest1 prefix', () => {
      expect(isStealthAddress('qstest1qpzry9x8gf2tvdw0s3jn54khce6mua7l')).toBe(true);
    });

    it('should return false for regular address', () => {
      expect(isStealthAddress('qaspa:qr123abc')).toBe(false);
    });

    it('should return false for kaspa address', () => {
      expect(isStealthAddress('kaspa:qr123abc')).toBe(false);
    });
  });

  describe('encodeStealthAddress/parseStealthAddress', () => {
    const testScanKey = new Uint8Array(32).fill(0x01);
    const testSpendKey = new Uint8Array(32).fill(0x02);

    it('should encode mainnet stealth address', () => {
      const encoded = encodeStealthAddress('qs', testScanKey, testSpendKey);
      expect(encoded.startsWith('qs1')).toBe(true);
    });

    it('should encode testnet stealth address', () => {
      const encoded = encodeStealthAddress('qstest', testScanKey, testSpendKey);
      expect(encoded.startsWith('qstest1')).toBe(true);
    });

    it('should round-trip encode/decode', () => {
      const encoded = encodeStealthAddress('qs', testScanKey, testSpendKey);
      const decoded = parseStealthAddress(encoded);

      expect(decoded.scan_pubkey).toEqual(testScanKey);
      expect(decoded.spend_pubkey).toEqual(testSpendKey);
    });

    it('should throw for invalid key size', () => {
      const shortKey = new Uint8Array(16);
      expect(() => encodeStealthAddress('qs', shortKey, testSpendKey))
        .toThrow('Invalid pubkey length');
    });
  });

  describe('validateStealthAddress', () => {
    const testScanKey = new Uint8Array(32).fill(0x01);
    const testSpendKey = new Uint8Array(32).fill(0x02);
    const validMainnet = encodeStealthAddress('qs', testScanKey, testSpendKey);
    const validTestnet = encodeStealthAddress('qstest', testScanKey, testSpendKey);

    it('should validate correct mainnet address', () => {
      const result = validateStealthAddress(validMainnet);
      expect(result.isValid).toBe(true);
      expect(result.network).toBe('mainnet');
      expect(result.error).toBeUndefined();
    });

    it('should validate correct testnet address', () => {
      const result = validateStealthAddress(validTestnet);
      expect(result.isValid).toBe(true);
      expect(result.network).toBe('testnet');
    });

    it('should reject address with wrong expected network', () => {
      const result = validateStealthAddress(validMainnet, 'testnet');
      expect(result.isValid).toBe(false);
      expect(result.error).toContain('Network mismatch');
    });

    it('should reject address with invalid prefix', () => {
      const result = validateStealthAddress('kaspa:qr123abc');
      expect(result.isValid).toBe(false);
      expect(result.error).toContain('Invalid prefix');
    });

    it('should reject address with corrupted checksum', () => {
      const corrupted = validMainnet.slice(0, -1) + 'x';
      const result = validateStealthAddress(corrupted);
      expect(result.isValid).toBe(false);
      expect(result.error).toContain('Bech32m decode error');
    });

    it('should reject address with all-zero scan pubkey', () => {
      const zeroScan = new Uint8Array(32).fill(0x00);
      const address = encodeStealthAddress('qs', zeroScan, testSpendKey);
      const result = validateStealthAddress(address);
      expect(result.isValid).toBe(false);
      expect(result.error).toContain('Invalid scan pubkey');
    });

    it('should reject address with all-zero spend pubkey', () => {
      const zeroSpend = new Uint8Array(32).fill(0x00);
      const address = encodeStealthAddress('qs', testScanKey, zeroSpend);
      const result = validateStealthAddress(address);
      expect(result.isValid).toBe(false);
      expect(result.error).toContain('Invalid spend pubkey');
    });
  });

  describe('tryParseStealthAddress', () => {
    const testScanKey = new Uint8Array(32).fill(0x01);
    const testSpendKey = new Uint8Array(32).fill(0x02);
    const validAddress = encodeStealthAddress('qs', testScanKey, testSpendKey);

    it('should return parsed address for valid input', () => {
      const result = tryParseStealthAddress(validAddress);
      expect(result).not.toBeNull();
      expect(result!.scan_pubkey).toEqual(testScanKey);
    });

    it('should return null for invalid address', () => {
      const result = tryParseStealthAddress('invalid');
      expect(result).toBeNull();
    });

    it('should return null for corrupted address', () => {
      const corrupted = validAddress.slice(0, -1) + 'x';
      const result = tryParseStealthAddress(corrupted);
      expect(result).toBeNull();
    });
  });
});
```

---

## Definition of Done

- [ ] kaspa-stealth добавлен в wasm/Cargo.toml
- [ ] Stealth биндинги созданы и компилируются
- [ ] WASM SDK собран (`./build-node` успешно)
- [ ] SDK скопирован в qaspa-pool/wasm/
- [ ] TypeScript типы созданы
- [ ] Wrapper модуль работает
- [ ] `validateStealthAddress` проходит все тесты валидации
- [ ] `tryParseStealthAddress` обрабатывает невалидные адреса без throw
- [ ] `bun test` для WASM проходит (включая validation тесты)
- [ ] `bun run dev` работает с импортом WASM

---

## Критические файлы

### Qaspa (модификация)
| Файл | Изменение |
|------|-----------|
| `/wasm/Cargo.toml` | Добавить kaspa-stealth |
| `/wasm/src/lib.rs` | Экспорт stealth модуля |
| `/wasm/src/stealth.rs` | НОВЫЙ: WASM биндинги |

### qaspa-pool (создание)
| Файл | Назначение |
|------|------------|
| `wasm/kaspa/` | Собранный SDK |
| `src/wasm/index.ts` | Wrapper над WASM |
| `src/types/wasm.ts` | TypeScript типы |

---

## Риски

| Риск | Митигация |
|------|-----------|
| Stealth не компилируется в WASM | Проверить no_std совместимость, убрать std зависимости |
| Размер WASM слишком большой | Включить wasm-opt, tree shaking |
| Cryptographic primitives fail | Использовать getrandom/js feature |

---

## Зависимости от других итераций
- **Зависит от**: Iteration 0 (project setup)
- **Блокирует**: Iteration 5 (stealth addresses в пуле)

---

## Следующая итерация
После завершения → [Iteration 2: Katpool Fork](./iteration-2-katpool-fork.md)
