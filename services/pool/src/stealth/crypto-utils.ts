/**
 * Stealth Cryptographic Utilities
 *
 * Shared cryptographic functions for stealth address operations.
 * Uses secp256k1 from @noble/curves for BIP-340 compatible operations.
 */

import { secp256k1 } from '@noble/curves/secp256k1';

/** ProjectivePoint class from secp256k1 */
export const ProjectivePoint = secp256k1.ProjectivePoint;

/** Generator point */
export const G = ProjectivePoint.BASE;

/** secp256k1 curve order */
export const CURVE_ORDER = secp256k1.CURVE.n;

/** Domain separator for Qaspa stealth key derivation */
export const STEALTH_DOMAIN = new TextEncoder().encode('qaspa-stealth');

/**
 * Convert bytes to bigint for scalar operations
 */
export function bytesToBigint(bytes: Uint8Array): bigint {
  return BigInt('0x' + Buffer.from(bytes).toString('hex'));
}

/**
 * Convert bigint to 32-byte array
 */
export function bigintToBytes32(n: bigint): Uint8Array {
  const hex = n.toString(16).padStart(64, '0');
  return new Uint8Array(Buffer.from(hex, 'hex'));
}

/**
 * Lift x-only public key (32 bytes) to full point.
 * Assumes even y-coordinate (like BIP-340 convention).
 */
export function liftX(xOnly: Uint8Array): InstanceType<typeof ProjectivePoint> {
  if (xOnly.length !== 32) {
    throw new Error(`Invalid x-only pubkey length: expected 32, got ${String(xOnly.length)}`);
  }

  // Add 0x02 prefix for even y (BIP-340 convention)
  const compressed = new Uint8Array(33);
  compressed[0] = 0x02;
  compressed.set(xOnly, 1);

  return ProjectivePoint.fromHex(compressed);
}
