/**
 * Stealth Output Creator
 *
 * Creates ephemeral outputs for stealth payments using real ECDH.
 * Implements BIP-340 compatible x-only key derivation with secp256k1.
 */

import { secp256k1 } from '@noble/curves/secp256k1';
import { sha256 } from '@noble/hashes/sha256';
import type { StealthAddress } from './address';
import { bytesToBigint, liftX, G, CURVE_ORDER, STEALTH_DOMAIN } from './crypto-utils';
import logger from '../utils/logger';

/** Stealth script version as defined in Qaspa protocol */
export const STEALTH_SCRIPT_VERSION = 16;

/**
 * Ephemeral output data for stealth payment
 */
export interface EphemeralOutput {
  /** 33-byte compressed ephemeral public key */
  ephemeralPubkey: Uint8Array;
  /** 1-byte view tag for fast scanning */
  viewTag: number;
  /** 32-byte destination public key (derived from stealth address) */
  destinationPubkey: Uint8Array;
}

/**
 * Script public key for transaction output
 */
export interface ScriptPublicKey {
  version: number;
  script: string;
}

/**
 * Complete stealth output ready for transaction
 */
export interface StealthOutput {
  /** Amount in sompi */
  amount: bigint;
  /** Script public key for stealth output */
  scriptPublicKey: ScriptPublicKey;
  /** Ephemeral data for tracking */
  ephemeral: EphemeralOutput;
}

/**
 * Create ephemeral output for stealth payment using real ECDH.
 *
 * Algorithm (secp256k1, BIP-340 compatible):
 * 1. Generate ephemeral keypair: r (random scalar), R = r*G
 * 2. ECDH: S = r * scan_pubkey
 * 3. Shared secret: s = sha256(S.x || S.y)
 * 4. View tag: s[0] (first byte of shared secret)
 * 5. Tweak: t = sha256("qaspa-stealth" || s)
 * 6. Destination: D = spend_pubkey + t*G (x-only output)
 */
export function createEphemeralOutput(stealthAddress: StealthAddress): EphemeralOutput {
  // 1. Generate ephemeral keypair
  const ephemeralPrivkey = secp256k1.utils.randomPrivateKey();
  const ephemeralScalar = bytesToBigint(ephemeralPrivkey);
  const R = G.multiply(ephemeralScalar);
  const ephemeralPubkey = new Uint8Array(R.toRawBytes(true)); // 33 bytes compressed

  // 2. ECDH: compute S = r * scan_pubkey
  const scanPoint = liftX(stealthAddress.scanPubkey);
  const S = scanPoint.multiply(ephemeralScalar);

  // 3. Compute shared secret: s = sha256(S.x || S.y)
  // Get uncompressed point bytes (65 bytes: 0x04 || x || y)
  const uncompressedS = new Uint8Array(S.toRawBytes(false));
  // Skip the 0x04 prefix, use x || y (64 bytes)
  const sharedSecret = sha256(uncompressedS.slice(1));

  // 4. View tag: first byte of shared secret
  const viewTag = sharedSecret[0];

  // 5. Compute tweak: t = sha256("qaspa-stealth" || s)
  const tweakInput = new Uint8Array(STEALTH_DOMAIN.length + sharedSecret.length);
  tweakInput.set(STEALTH_DOMAIN, 0);
  tweakInput.set(sharedSecret, STEALTH_DOMAIN.length);
  const tweakHash = sha256(tweakInput);

  // Convert tweak to scalar (mod curve order)
  const tweakScalar = bytesToBigint(tweakHash) % CURVE_ORDER;

  // 6. Destination: D = spend_pubkey + t*G
  const spendPoint = liftX(stealthAddress.spendPubkey);
  const tweakPoint = G.multiply(tweakScalar);
  const D = spendPoint.add(tweakPoint);

  // Extract x-only destination (32 bytes)
  const destinationCompressed = new Uint8Array(D.toRawBytes(true)); // 33 bytes
  const destinationPubkey = destinationCompressed.slice(1); // Remove prefix, keep x-coordinate

  logger.debug(
    `Created stealth ephemeral output (viewTag: ${String(viewTag)}, prefix: ${stealthAddress.prefix})`
  );

  return {
    ephemeralPubkey,
    viewTag,
    destinationPubkey,
  };
}

/**
 * Build script public key from ephemeral output
 *
 * Stealth script format (66 bytes):
 * - [0:33]  ephemeral_pubkey (33 bytes compressed)
 * - [33]    view_tag (1 byte)
 * - [34:66] destination_pubkey (32 bytes)
 */
export function buildStealthScript(ephemeral: EphemeralOutput): ScriptPublicKey {
  const scriptBytes = new Uint8Array(66);
  scriptBytes.set(ephemeral.ephemeralPubkey, 0);
  scriptBytes[33] = ephemeral.viewTag;
  scriptBytes.set(ephemeral.destinationPubkey, 34);

  const script = Buffer.from(scriptBytes).toString('hex');

  return {
    version: STEALTH_SCRIPT_VERSION,
    script,
  };
}

/**
 * Create complete stealth output for payment
 *
 * @param stealthAddress Recipient's stealth address
 * @param amount Payment amount in sompi
 * @returns Complete stealth output ready for transaction
 */
export function createStealthOutput(
  stealthAddress: StealthAddress,
  amount: bigint
): StealthOutput {
  const ephemeral = createEphemeralOutput(stealthAddress);
  const scriptPublicKey = buildStealthScript(ephemeral);

  logger.debug(
    `Created stealth output (amount: ${amount.toString()}, viewTag: ${String(ephemeral.viewTag)})`
  );

  return {
    amount,
    scriptPublicKey,
    ephemeral,
  };
}

/**
 * Create multiple stealth outputs for batch payments
 *
 * @param payments Array of recipient addresses and amounts
 * @returns Array of stealth outputs
 */
export function createStealthOutputBatch(
  payments: Array<{ address: StealthAddress; amount: bigint }>
): StealthOutput[] {
  return payments.map(({ address, amount }) => createStealthOutput(address, amount));
}

/**
 * Validate ephemeral output structure
 */
export function validateEphemeralOutput(ephemeral: EphemeralOutput): boolean {
  // Check ephemeral pubkey is 33 bytes and starts with valid prefix
  if (ephemeral.ephemeralPubkey.length !== 33) {
    return false;
  }
  if (ephemeral.ephemeralPubkey[0] !== 0x02 && ephemeral.ephemeralPubkey[0] !== 0x03) {
    return false;
  }

  // Check view tag is single byte
  if (ephemeral.viewTag < 0 || ephemeral.viewTag > 255) {
    return false;
  }

  // Check destination pubkey is 32 bytes
  if (ephemeral.destinationPubkey.length !== 32) {
    return false;
  }

  return true;
}

/**
 * Parse ephemeral output from script bytes
 */
export function parseEphemeralFromScript(scriptHex: string): EphemeralOutput | null {
  const scriptBytes = Buffer.from(scriptHex, 'hex');

  if (scriptBytes.length !== 66) {
    return null;
  }

  return {
    ephemeralPubkey: new Uint8Array(scriptBytes.subarray(0, 33)),
    viewTag: scriptBytes[33],
    destinationPubkey: new Uint8Array(scriptBytes.subarray(34, 66)),
  };
}
