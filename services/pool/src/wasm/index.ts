/**
 * WASM SDK wrapper for qaspa-pool
 *
 * This module provides the interface to kaspa-wasm SDK.
 *
 * =============================================================================
 * STEALTH ADDRESS WASM STATUS (Research completed 2024-12)
 * =============================================================================
 *
 * CURRENT STATE:
 * - Stealth криптография реализована в чистом TypeScript через @noble/curves
 * - Реализация находится в src/stealth/ (address.ts, output.ts, derive.ts)
 * - Все операции РАБОТАЮТ: createStealthOutput, deriveSharedSecret, и т.д.
 *
 * RUST КРЕЙТ СТАТУС:
 * - crypto/stealth/ - Rust крейт 100% готов (sender.rs, receiver.rs, keys.rs)
 * - НО: wasm-bindgen НЕ добавлен в зависимости
 * - НО: wasm feature объявлен в Cargo.toml, но пустой
 * - НО: kaspa-stealth НЕ экспортируется в wasm/src/lib.rs
 *
 * ПОЧЕМУ НЕ ДЕЛАЕМ WASM ИНТЕГРАЦИЮ СЕЙЧАС:
 * 1. TypeScript реализация через @noble/curves РАБОТАЕТ и production-ready
 * 2. Noble библиотеки аудированы и широко используются
 * 3. Stealth операции выполняются РЕДКО (только при payouts, раз в несколько минут)
 * 4. 10x разница в скорости не критична для таких редких операций
 * 5. Добавление WASM усложняет билд-процесс и создаёт риск сломать kaspa-wasm
 *
 * КОГДА ИМЕЕТ СМЫСЛ ДЕЛАТЬ WASM:
 * - Если pool будет обрабатывать тысячи payouts в секунду
 * - Если появятся проблемы с производительностью stealth операций
 * - Если нужны constant-time гарантии (защита от side-channel атак)
 *
 * ПЛАН ИНТЕГРАЦИИ (когда понадобится):
 * 1. Добавить wasm-bindgen в crypto/stealth/Cargo.toml
 * 2. Создать crypto/stealth/src/wasm/mod.rs с bindings
 * 3. Добавить kaspa-stealth в wasm/Cargo.toml
 * 4. Экспортировать в wasm/src/lib.rs
 * 5. Пересобрать: wasm-pack build --target nodejs
 * 6. Обновить импорты в этом файле
 *
 * Подробный план: /Users/belief/.claude/plans/rippling-sauteeing-seahorse.md
 * =============================================================================
 */

// Re-export stealth address functionality (pure TypeScript implementation)
export {
  isStealthAddress,
  parseStealthAddress,
  tryParseStealthAddress,
  encodeStealthAddress,
  validateStealthAddress,
  validateMinerAddress,
  getNetworkFromAddress,
  getPrefixForNetwork,
  STEALTH_ADDRESS_SIZE,
  MAINNET_PREFIX,
  TESTNET_PREFIX,
  StealthAddressError,
  type StealthAddress,
  type StealthPrefix,
  type StealthValidationResult,
  type NetworkType,
} from '../stealth/address';

/**
 * Ephemeral output for stealth payment
 *
 * NOTE: Этот интерфейс дублирует EphemeralOutput из src/stealth/output.ts
 * Оставлен для обратной совместимости. Используй импорт из '../stealth' вместо этого.
 *
 * @deprecated Импортируй из '../stealth' напрямую
 */
export interface EphemeralOutput {
  /** 33 bytes compressed ephemeral public key */
  ephemeralPubkey: Uint8Array;
  /** View tag for fast scanning (1 byte) */
  viewTag: number;
  /** 32 bytes destination public key */
  destinationPubkey: Uint8Array;
}

/**
 * Initialize WASM module
 * Currently a no-op since stealth is implemented in pure TypeScript
 * Will be needed when kaspa-wasm is integrated
 */
export async function initWasm(): Promise<void> {
  // No initialization needed for pure TypeScript implementation
  // When kaspa-wasm is available:
  // if (typeof kaspaWasm.init === 'function') {
  //   await kaspaWasm.init();
  // }
}

/**
 * Create ephemeral output for stealth payment (WASM версия - НЕ ИСПОЛЬЗУЕТСЯ)
 *
 * СТАТУС: Эта функция-заглушка НЕ НУЖНА.
 *
 * Работающая реализация находится в src/stealth/output.ts:
 * - createStealthOutput() - создание полного output с amount
 * - createEphemeralOutput() - создание ephemeral данных
 *
 * Используй импорт напрямую:
 * ```typescript
 * import { createStealthOutput } from '../stealth';
 * ```
 *
 * WASM версия будет добавлена только если:
 * - Появятся проблемы с производительностью (тысячи payouts/сек)
 * - Потребуется constant-time гарантия (side-channel защита)
 *
 * @deprecated НЕ ИСПОЛЬЗУЙ. Импортируй из '../stealth' напрямую.
 */
export function createStealthOutput(_stealthAddress: unknown): EphemeralOutput {
  throw new Error(
    'Эта функция-заглушка не нужна. ' +
      'Используй импорт из "../stealth": ' +
      'import { createStealthOutput } from "../stealth";'
  );
}

/**
 * Derive one-time address from stealth address (WASM версия - НЕ ИСПОЛЬЗУЕТСЯ)
 *
 * СТАТУС: Эта функция-заглушка НЕ НУЖНА.
 *
 * Работающая реализация находится в src/stealth/derive.ts:
 * - deriveDestination() - деривация destination pubkey
 * - deriveSharedSecret() - ECDH shared secret
 * - deriveSpendingKey() - ключ для траты (receiver side)
 *
 * Используй импорт напрямую:
 * ```typescript
 * import { deriveDestination, deriveSharedSecret } from '../stealth';
 * ```
 *
 * @deprecated НЕ ИСПОЛЬЗУЙ. Импортируй из '../stealth' напрямую.
 */
export function deriveOneTimeAddress(
  _scanPubkey: Uint8Array,
  _spendPubkey: Uint8Array,
  _ephemeralPrivkey: Uint8Array
): Uint8Array {
  throw new Error(
    'Эта функция-заглушка не нужна. ' +
      'Используй импорт из "../stealth": ' +
      'import { deriveDestination } from "../stealth";'
  );
}
