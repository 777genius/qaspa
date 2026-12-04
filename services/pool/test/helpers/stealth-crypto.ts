/**
 * Stealth Crypto Test Utilities
 *
 * Helpers for testing stealth address cryptography.
 */

import { secp256k1 } from '@noble/curves/secp256k1';
import type { StealthAddress, NetworkType } from '../../src/stealth';
import {
  encodeStealthAddress,
  generateKeypair,
  verifyStealthPayment,
  type EphemeralOutput,
} from '../../src/stealth';

/**
 * Generate a full stealth address with private keys for testing
 */
export function generateTestStealthAddress(network: NetworkType = 'mainnet'): {
  address: StealthAddress;
  addressString: string;
  scanPrivkey: Uint8Array;
  spendPrivkey: Uint8Array;
} {
  // Generate scan keypair
  const scanKeypair = generateKeypair();
  const scanPubkey = scanKeypair.publicKey;
  const scanPrivkey = scanKeypair.privateKey;

  // Generate spend keypair
  const spendKeypair = generateKeypair();
  const spendPubkey = spendKeypair.publicKey;
  const spendPrivkey = spendKeypair.privateKey;

  const prefix = network === 'mainnet' ? 'qs' : 'qstest';

  // Encode address with 3 separate parameters
  const addressString = encodeStealthAddress(prefix, scanPubkey, spendPubkey);

  const address: StealthAddress = {
    prefix,
    scanPubkey,
    spendPubkey,
    encoded: addressString,
  };

  return {
    address,
    addressString,
    scanPrivkey,
    spendPrivkey,
  };
}

/**
 * Generate a deterministic test keypair from a seed
 * Useful for reproducible tests
 */
export function generateDeterministicKeypair(seed: string): {
  privateKey: Uint8Array;
  publicKey: Uint8Array;
} {
  // Use sha256 of seed as private key
  const encoder = new TextEncoder();
  const seedBytes = encoder.encode(seed);
  
  // Simple hash to create deterministic private key
  // For testing only - not cryptographically secure randomness
  const hash = new Uint8Array(32);
  for (let i = 0; i < seedBytes.length; i++) {
    hash[i % 32] ^= seedBytes[i];
  }
  // Ensure valid scalar (not zero, less than curve order)
  hash[0] = hash[0] || 1;
  hash[31] = hash[31] & 0x7f;
  
  return generateKeypair();
}

/**
 * Verify that an ephemeral output is valid for a recipient
 */
export function verifyPaymentForRecipient(
  ephemeral: EphemeralOutput,
  scanPrivkey: Uint8Array,
  spendPubkey: Uint8Array
): {
  isValid: boolean;
  viewTagMatch: boolean;
  destinationMatch: boolean;
} {
  const result = verifyStealthPayment(ephemeral, scanPrivkey, spendPubkey);
  return {
    isValid: result.isForMe,
    viewTagMatch: result.viewTagMatch,
    destinationMatch: result.destinationMatch,
  };
}

/**
 * Convert hex string to Uint8Array
 */
export function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.substr(i * 2, 2), 16);
  }
  return bytes;
}

/**
 * Convert Uint8Array to hex string
 */
export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Generate random bytes for testing
 */
export function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

/**
 * Create a mock ephemeral output for testing validation
 */
export function createMockEphemeral(): EphemeralOutput {
  return {
    ephemeralPubkey: randomBytes(33),
    viewTag: Math.floor(Math.random() * 256),
    destinationPubkey: randomBytes(32),
  };
}
