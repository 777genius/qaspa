/**
 * Stealth address handling for Qaspa
 *
 * Stealth addresses use bech32m encoding with prefix qs1 (mainnet) or qstest1 (testnet)
 * Format: [prefix]1[data] where data = scan_pubkey (32 bytes) + spend_pubkey (32 bytes)
 */

import { bech32m } from '@scure/base';
import { getErrorMessage } from '../utils/errors';

/** Stealth address size in bytes (scan_pubkey + spend_pubkey) */
export const STEALTH_ADDRESS_SIZE = 64;

/** Mainnet stealth address prefix */
export const MAINNET_PREFIX = 'qs';

/** Testnet stealth address prefix */
export const TESTNET_PREFIX = 'qstest';

export type StealthPrefix = typeof MAINNET_PREFIX | typeof TESTNET_PREFIX;
export type NetworkType = 'mainnet' | 'testnet';

/**
 * Parsed stealth address
 */
export interface StealthAddress {
  prefix: StealthPrefix;
  scanPubkey: Uint8Array;
  spendPubkey: Uint8Array;
  encoded: string;
}

/**
 * Validation result with error details
 */
export interface StealthValidationResult {
  isValid: boolean;
  network?: NetworkType;
  error?: string;
}

/**
 * Custom error for stealth address operations
 */
export class StealthAddressError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StealthAddressError';
  }
}

/**
 * Check if string looks like a stealth address (quick prefix check)
 */
export function isStealthAddress(address: string): boolean {
  const lower = address.toLowerCase();
  return lower.startsWith('qs1') || lower.startsWith('qstest1');
}

/**
 * Get network type from address prefix
 */
export function getNetworkFromAddress(address: string): NetworkType | null {
  const lower = address.toLowerCase();
  if (lower.startsWith('qstest1')) return 'testnet';
  if (lower.startsWith('qs1')) return 'mainnet';
  return null;
}

/**
 * Get prefix for network type
 */
export function getPrefixForNetwork(network: NetworkType): StealthPrefix {
  return network === 'testnet' ? TESTNET_PREFIX : MAINNET_PREFIX;
}

/**
 * Validate stealth address with full bech32m and structure checks
 * @param address Stealth address to validate
 * @param expectedNetwork Optional expected network (mainnet/testnet)
 * @returns Validation result with error details if invalid
 */
export function validateStealthAddress(
  address: string,
  expectedNetwork?: NetworkType
): StealthValidationResult {
  // Quick prefix check
  const network = getNetworkFromAddress(address);

  if (!network) {
    return {
      isValid: false,
      error: 'Invalid prefix: must start with qs1 (mainnet) or qstest1 (testnet)',
    };
  }

  const hrp = getPrefixForNetwork(network);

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
    // Use limit of 200 to match encode (stealth addresses are ~110 chars)
    const decoded = bech32m.decode(address as `${string}1${string}`, 200);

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
        error: `Invalid data length: expected ${String(STEALTH_ADDRESS_SIZE)} bytes, got ${String(data.length)}`,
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
      error: `Bech32m decode error: ${getErrorMessage(error)}`,
    };
  }
}

/**
 * Parse stealth address from bech32m string
 * @param address Stealth address (qs1... or qstest1...)
 * @returns Parsed stealth address
 * @throws StealthAddressError if address is invalid
 */
export function parseStealthAddress(address: string): StealthAddress {
  const validation = validateStealthAddress(address);

  if (!validation.isValid) {
    throw new StealthAddressError(validation.error ?? 'Invalid stealth address');
  }

  if (!validation.network) {
    throw new StealthAddressError('Network detection failed');
  }
  const network = validation.network;
  const hrp = getPrefixForNetwork(network);

  const decoded = bech32m.decode(address as `${string}1${string}`, 200);
  const data = bech32m.fromWords(decoded.words);
  const bytes = new Uint8Array(data);

  return {
    prefix: hrp,
    scanPubkey: bytes.slice(0, 32),
    spendPubkey: bytes.slice(32, 64),
    encoded: address,
  };
}

/**
 * Try to parse stealth address, returning null if invalid
 */
export function tryParseStealthAddress(address: string): StealthAddress | null {
  try {
    return parseStealthAddress(address);
  } catch {
    return null;
  }
}

/**
 * Encode stealth address to bech32m
 * @param prefix Network prefix (qs or qstest)
 * @param scanPubkey 32-byte scan public key
 * @param spendPubkey 32-byte spend public key
 * @returns Encoded stealth address
 * @throws StealthAddressError if pubkey lengths are invalid
 */
export function encodeStealthAddress(
  prefix: StealthPrefix,
  scanPubkey: Uint8Array,
  spendPubkey: Uint8Array
): string {
  if (scanPubkey.length !== 32) {
    throw new StealthAddressError(`Invalid scan pubkey length: expected 32, got ${String(scanPubkey.length)}`);
  }

  if (spendPubkey.length !== 32) {
    throw new StealthAddressError(`Invalid spend pubkey length: expected 32, got ${String(spendPubkey.length)}`);
  }

  const data = new Uint8Array(STEALTH_ADDRESS_SIZE);
  data.set(scanPubkey, 0);
  data.set(spendPubkey, 32);

  const words = bech32m.toWords(data);
  // Use limit of 200 to accommodate 64 bytes of data (stealth addresses are ~110 chars)
  // Default limit of 90 is too small for stealth addresses
  return bech32m.encode(prefix, words, 200);
}

/**
 * Validate miner address for pool authorization
 * Returns type and parsed stealth address if applicable
 */
export function validateMinerAddress(
  address: string,
  poolNetwork: NetworkType
): { valid: boolean; type: 'stealth' | 'regular'; stealthAddress?: StealthAddress; error?: string } {
  // Check if it's a stealth address
  if (isStealthAddress(address)) {
    const validation = validateStealthAddress(address, poolNetwork);

    if (!validation.isValid) {
      return {
        valid: false,
        type: 'stealth',
        error: validation.error,
      };
    }

    return {
      valid: true,
      type: 'stealth',
      stealthAddress: parseStealthAddress(address),
    };
  }

  // Regular Qaspa address validation
  // Format: qaspa:qr... or qaspatest:qr...
  const expectedPrefix = poolNetwork === 'testnet' ? 'qaspatest:' : 'qaspa:';

  if (!address.toLowerCase().startsWith(expectedPrefix)) {
    return {
      valid: false,
      type: 'regular',
      error: `Invalid address prefix: expected ${expectedPrefix}`,
    };
  }

  // Basic length check (real validation would decode the address)
  if (address.length < 40) {
    return {
      valid: false,
      type: 'regular',
      error: 'Address too short',
    };
  }

  return { valid: true, type: 'regular' };
}
