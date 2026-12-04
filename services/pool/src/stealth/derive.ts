/**
 * Stealth Address Derivation
 *
 * Recipient-side functions for verifying and spending stealth payments.
 * Uses the same ECDH algorithm as output creation, but from recipient's perspective.
 */

import { secp256k1 } from '@noble/curves/secp256k1';
import { sha256 } from '@noble/hashes/sha256';
import type { EphemeralOutput } from './output';
import {
  bytesToBigint,
  bigintToBytes32,
  liftX,
  G,
  CURVE_ORDER,
  STEALTH_DOMAIN,
  ProjectivePoint,
} from './crypto-utils';

/**
 * Derive shared secret from ephemeral pubkey and scan private key.
 *
 * Algorithm:
 * 1. Parse ephemeral pubkey R from 33-byte compressed form
 * 2. Compute S = scan_privkey * R (ECDH)
 * 3. Return s = sha256(S.x || S.y)
 *
 * @param ephemeralPubkey 33-byte compressed ephemeral public key from output
 * @param scanPrivkey 32-byte scan private key
 * @returns 32-byte shared secret
 */
export function deriveSharedSecret(
  ephemeralPubkey: Uint8Array,
  scanPrivkey: Uint8Array
): Uint8Array {
  if (ephemeralPubkey.length !== 33) {
    throw new Error(`Invalid ephemeral pubkey length: expected 33, got ${String(ephemeralPubkey.length)}`);
  }
  if (scanPrivkey.length !== 32) {
    throw new Error(`Invalid scan privkey length: expected 32, got ${String(scanPrivkey.length)}`);
  }

  // Parse ephemeral pubkey
  const R = ProjectivePoint.fromHex(ephemeralPubkey);

  // ECDH: S = scan_privkey * R
  const scanScalar = bytesToBigint(scanPrivkey);
  const S = R.multiply(scanScalar);

  // Shared secret: s = sha256(S.x || S.y)
  const uncompressedS = new Uint8Array(S.toRawBytes(false));
  // Skip the 0x04 prefix, use x || y (64 bytes)
  return sha256(uncompressedS.slice(1));
}

/**
 * Compute view tag from shared secret.
 *
 * @param sharedSecret 32-byte shared secret from deriveSharedSecret
 * @returns View tag (0-255)
 */
export function computeViewTag(sharedSecret: Uint8Array): number {
  if (sharedSecret.length !== 32) {
    throw new Error(`Invalid shared secret length: expected 32, got ${String(sharedSecret.length)}`);
  }
  return sharedSecret[0];
}

/**
 * Derive destination pubkey from shared secret and spend pubkey.
 *
 * Algorithm:
 * 1. Compute tweak t = sha256("qaspa-stealth" || s)
 * 2. Compute D = spend_pubkey + t*G
 * 3. Return D.x (32 bytes x-only)
 *
 * @param sharedSecret 32-byte shared secret from deriveSharedSecret
 * @param spendPubkey 32-byte x-only spend public key
 * @returns 32-byte x-only destination public key
 */
export function deriveDestination(
  sharedSecret: Uint8Array,
  spendPubkey: Uint8Array
): Uint8Array {
  if (sharedSecret.length !== 32) {
    throw new Error(`Invalid shared secret length: expected 32, got ${String(sharedSecret.length)}`);
  }
  if (spendPubkey.length !== 32) {
    throw new Error(`Invalid spend pubkey length: expected 32, got ${String(spendPubkey.length)}`);
  }

  // Compute tweak: t = sha256("qaspa-stealth" || s)
  const tweakInput = new Uint8Array(STEALTH_DOMAIN.length + sharedSecret.length);
  tweakInput.set(STEALTH_DOMAIN, 0);
  tweakInput.set(sharedSecret, STEALTH_DOMAIN.length);
  const tweakHash = sha256(tweakInput);

  // Convert tweak to scalar (mod curve order)
  const tweakScalar = bytesToBigint(tweakHash) % CURVE_ORDER;

  // D = spend_pubkey + t*G
  const spendPoint = liftX(spendPubkey);
  const tweakPoint = G.multiply(tweakScalar);
  const D = spendPoint.add(tweakPoint);

  // Return x-only destination (32 bytes)
  const destinationCompressed = new Uint8Array(D.toRawBytes(true));
  return destinationCompressed.slice(1);
}

/**
 * Derive spending private key from shared secret and spend private key.
 *
 * Algorithm:
 * 1. Compute tweak t = sha256("qaspa-stealth" || s)
 * 2. Compute spending_key = spend_privkey + t (mod n)
 *
 * @param sharedSecret 32-byte shared secret from deriveSharedSecret
 * @param spendPrivkey 32-byte spend private key
 * @returns 32-byte spending private key for the one-time address
 */
export function deriveSpendingKey(
  sharedSecret: Uint8Array,
  spendPrivkey: Uint8Array
): Uint8Array {
  if (sharedSecret.length !== 32) {
    throw new Error(`Invalid shared secret length: expected 32, got ${String(sharedSecret.length)}`);
  }
  if (spendPrivkey.length !== 32) {
    throw new Error(`Invalid spend privkey length: expected 32, got ${String(spendPrivkey.length)}`);
  }

  // Compute tweak: t = sha256("qaspa-stealth" || s)
  const tweakInput = new Uint8Array(STEALTH_DOMAIN.length + sharedSecret.length);
  tweakInput.set(STEALTH_DOMAIN, 0);
  tweakInput.set(sharedSecret, STEALTH_DOMAIN.length);
  const tweakHash = sha256(tweakInput);

  // Convert to scalars
  const tweakScalar = bytesToBigint(tweakHash) % CURVE_ORDER;
  const spendScalar = bytesToBigint(spendPrivkey);

  // spending_key = spend_privkey + tweak (mod n)
  const spendingScalar = (spendScalar + tweakScalar) % CURVE_ORDER;

  return bigintToBytes32(spendingScalar);
}

/**
 * Verification result for stealth payment
 */
export interface StealthVerificationResult {
  /** Payment is for this recipient (all checks pass) */
  isForMe: boolean;
  /** View tag matches expected value */
  viewTagMatch: boolean;
  /** Destination matches derived value */
  destinationMatch: boolean;
  /** Derived shared secret (for further operations) */
  sharedSecret: Uint8Array;
}

/**
 * Verify if a stealth payment is for the recipient.
 *
 * Fast check: First verify view_tag (1-byte comparison).
 * If view_tag matches, verify destination pubkey matches.
 *
 * @param ephemeral Ephemeral output from transaction
 * @param scanPrivkey Recipient's 32-byte scan private key
 * @param spendPubkey Recipient's 32-byte x-only spend public key
 * @returns Verification result
 */
export function verifyStealthPayment(
  ephemeral: EphemeralOutput,
  scanPrivkey: Uint8Array,
  spendPubkey: Uint8Array
): StealthVerificationResult {
  // Derive shared secret
  const sharedSecret = deriveSharedSecret(ephemeral.ephemeralPubkey, scanPrivkey);

  // Fast check: view tag
  const expectedViewTag = computeViewTag(sharedSecret);
  const viewTagMatch = ephemeral.viewTag === expectedViewTag;

  // If view tag doesn't match, payment is not for us (fast rejection)
  if (!viewTagMatch) {
    return {
      isForMe: false,
      viewTagMatch: false,
      destinationMatch: false,
      sharedSecret,
    };
  }

  // Slow check: destination pubkey
  const expectedDestination = deriveDestination(sharedSecret, spendPubkey);
  const destinationMatch = arraysEqual(ephemeral.destinationPubkey, expectedDestination);

  return {
    isForMe: destinationMatch,
    viewTagMatch,
    destinationMatch,
    sharedSecret,
  };
}

/**
 * Compare two Uint8Arrays for equality
 */
function arraysEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * Get public key from private key (x-only format)
 *
 * @param privkey 32-byte private key
 * @returns 32-byte x-only public key
 */
export function getPublicKey(privkey: Uint8Array): Uint8Array {
  if (privkey.length !== 32) {
    throw new Error(`Invalid privkey length: expected 32, got ${String(privkey.length)}`);
  }

  const scalar = bytesToBigint(privkey);
  const P = G.multiply(scalar);
  const compressed = new Uint8Array(P.toRawBytes(true));
  return compressed.slice(1); // Return x-only (32 bytes)
}

/**
 * Check if a point has even y-coordinate
 */
function hasEvenY(privkey: Uint8Array): boolean {
  const scalar = bytesToBigint(privkey);
  const P = G.multiply(scalar);
  const compressed = new Uint8Array(P.toRawBytes(true));
  // 0x02 = even y, 0x03 = odd y
  return compressed[0] === 0x02;
}

/**
 * Negate a private key (returns CURVE_ORDER - privkey)
 */
function negatePrivkey(privkey: Uint8Array): Uint8Array {
  const scalar = bytesToBigint(privkey);
  const negated = CURVE_ORDER - scalar;
  return bigintToBytes32(negated);
}

/**
 * Generate a random keypair for testing
 *
 * BIP-340 convention: The private key is negated if necessary so that
 * the corresponding public key has an even y-coordinate.
 * This ensures liftX(pubkey) always recovers the correct point.
 *
 * @returns Object with privateKey (32 bytes) and publicKey (32 bytes x-only)
 */
export function generateKeypair(): { privateKey: Uint8Array; publicKey: Uint8Array } {
  let privateKey = secp256k1.utils.randomPrivateKey();

  // BIP-340: Negate private key if public key has odd y
  if (!hasEvenY(privateKey)) {
    privateKey = negatePrivkey(privateKey);
  }

  const publicKey = getPublicKey(privateKey);
  return { privateKey, publicKey };
}
