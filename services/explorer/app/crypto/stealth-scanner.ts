/**
 * Client-side stealth output scanner using @noble/curves v2.x
 *
 * SECURITY: scan_secret NEVER leaves the browser.
 * All cryptographic operations are performed locally.
 */

import { secp256k1 } from "@noble/curves/secp256k1.js";
import { blake2b } from "@noble/hashes/blake2.js";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";

// Re-export bech32 decoder for convenience
export { decodeStealthAddress, isValidStealthAddressFormat } from "./bech32";

// Domain separators matching Qaspa Rust implementation
const VIEW_TAG_DOMAIN = new TextEncoder().encode("StealthViewTag");
const BLINDING_FACTOR_DOMAIN = new TextEncoder().encode("StealthBlindingFactor");

export interface ScanResult {
  blindingFactor: string; // hex, needed for spending
  destinationPubkey: string; // hex, x-only 32 bytes
}

/**
 * StealthScanner performs client-side scanning of stealth outputs
 * to determine ownership without revealing which outputs belong to the user.
 */
export class StealthScanner {
  private scanSecret: Uint8Array;

  /**
   * Create a scanner with the user's scan_secret
   * @param scanSecretHex - 64 hex characters (32 bytes)
   */
  constructor(scanSecretHex: string) {
    const cleanHex = scanSecretHex.toLowerCase().replace(/^0x/, "");
    if (cleanHex.length !== 64) {
      throw new Error("scan_secret must be 32 bytes (64 hex characters)");
    }
    if (!/^[0-9a-f]+$/.test(cleanHex)) {
      throw new Error("scan_secret must be valid hex");
    }
    this.scanSecret = hexToBytes(cleanHex);
  }

  /**
   * Fast check: returns true if view_tag matches (1/256 false positive rate)
   * Rejects 255/256 outputs instantly without expensive verification.
   *
   * @param ephemeralPubkeyHex - 66 hex chars (33 bytes compressed pubkey)
   * @param viewTag - 0-255
   */
  checkViewTag(ephemeralPubkeyHex: string, viewTag: number): boolean {
    try {
      // Use built-in ECDH - returns x-coordinate of shared point
      const sharedSecret = secp256k1.getSharedSecret(
        this.scanSecret,
        hexToBytes(ephemeralPubkeyHex)
      );

      // sharedSecret is 33 bytes (compressed point), we need x-coordinate (bytes 1-32)
      const xCoord = sharedSecret.slice(1, 33);

      // View tag = Blake2b(key="StealthViewTag", data=xCoord)[0]
      const hash = blake2b(xCoord, {
        key: VIEW_TAG_DOMAIN,
        dkLen: 32,
      });
      const expectedTag = hash[0];

      return expectedTag === viewTag;
    } catch {
      return false;
    }
  }

  /**
   * Full ownership verification.
   * Returns ScanResult if output belongs to us, null otherwise.
   *
   * @param ephemeralPubkeyHex - 66 hex chars (33 bytes compressed)
   * @param viewTag - 0-255
   * @param destinationPubkeyHex - 64 hex chars (32 bytes x-only)
   * @param spendPubkeyHex - 64 hex chars (32 bytes x-only, from stealth address)
   */
  scanOutput(
    ephemeralPubkeyHex: string,
    viewTag: number,
    destinationPubkeyHex: string,
    spendPubkeyHex: string
  ): ScanResult | null {
    // Fast rejection via view tag
    if (!this.checkViewTag(ephemeralPubkeyHex, viewTag)) {
      return null;
    }

    try {
      // Compute shared secret again for blinding factor
      const sharedSecret = secp256k1.getSharedSecret(
        this.scanSecret,
        hexToBytes(ephemeralPubkeyHex)
      );
      const xCoord = sharedSecret.slice(1, 33);

      // Blinding factor = Blake2b(key="StealthBlindingFactor", data=xCoord)
      const blindingFactor = blake2b(xCoord, {
        key: BLINDING_FACTOR_DOMAIN,
        dkLen: 32,
      });

      // Expected destination = spendPubkey + blindingFactor * G
      // tweakPoint = blindingFactor * G
      const tweakPoint = secp256k1.Point.BASE.multiply(bytesToBigInt(blindingFactor));

      const destHexLower = destinationPubkeyHex.toLowerCase();
      const spendHexLower = spendPubkeyHex.toLowerCase();

      // Try even parity for spend pubkey (02 prefix)
      try {
        const spendPointEven = secp256k1.Point.fromHex("02" + spendHexLower);
        const expectedDestEven = spendPointEven.add(tweakPoint);
        const expectedDestEvenX = bytesToHex(expectedDestEven.toBytes(true).slice(1, 33));

        if (expectedDestEvenX === destHexLower) {
          return {
            blindingFactor: bytesToHex(blindingFactor),
            destinationPubkey: destHexLower,
          };
        }
      } catch {
        // Invalid even parity, try odd
      }

      // Try odd parity for spend pubkey (03 prefix)
      try {
        const spendPointOdd = secp256k1.Point.fromHex("03" + spendHexLower);
        const expectedDestOdd = spendPointOdd.add(tweakPoint);
        const expectedDestOddX = bytesToHex(expectedDestOdd.toBytes(true).slice(1, 33));

        if (expectedDestOddX === destHexLower) {
          return {
            blindingFactor: bytesToHex(blindingFactor),
            destinationPubkey: destHexLower,
          };
        }
      } catch {
        // Invalid odd parity
      }

      // False positive from view tag collision (1/256 chance)
      return null;
    } catch {
      return null;
    }
  }

  /**
   * Batch scan multiple outputs efficiently.
   * Yields results as they are found.
   *
   * @param outputs - Array of outputs to scan
   * @param spendPubkeyHex - User's spend pubkey from stealth address
   * @param onProgress - Callback for progress updates
   */
  *scanBatch<T extends { ephemeral_pubkey: string; view_tag: number; destination_pubkey: string }>(
    outputs: T[],
    spendPubkeyHex: string,
    onProgress?: (scanned: number, total: number, matches: number) => void
  ): Generator<T & { blinding_factor: string }, void, unknown> {
    let matches = 0;
    const total = outputs.length;

    for (let i = 0; i < outputs.length; i++) {
      const output = outputs[i];

      const result = this.scanOutput(
        output.ephemeral_pubkey,
        output.view_tag,
        output.destination_pubkey,
        spendPubkeyHex
      );

      if (result) {
        matches++;
        yield { ...output, blinding_factor: result.blindingFactor };
      }

      // Report progress every 100 outputs
      if (onProgress && (i + 1) % 100 === 0) {
        onProgress(i + 1, total, matches);
      }
    }

    // Final progress report
    if (onProgress) {
      onProgress(total, total, matches);
    }
  }

  /**
   * Cleanup scan_secret from memory.
   * Call this when done scanning.
   */
  destroy(): void {
    this.scanSecret.fill(0);
  }
}

/**
 * Convert Uint8Array to BigInt (big-endian)
 */
function bytesToBigInt(bytes: Uint8Array): bigint {
  return BigInt("0x" + bytesToHex(bytes));
}

/**
 * Parse a stealth address to extract scan_pubkey and spend_pubkey.
 * Stealth address payload is 64 bytes: [32 scan_pubkey][32 spend_pubkey]
 *
 * @param addressPayloadHex - 128 hex chars (64 bytes)
 * @returns { scanPubkey, spendPubkey } both as 64 hex chars
 */
export function parseStealthAddressPayload(addressPayloadHex: string): {
  scanPubkey: string;
  spendPubkey: string;
} {
  const cleanHex = addressPayloadHex.toLowerCase().replace(/^0x/, "");
  if (cleanHex.length !== 128) {
    throw new Error("Stealth address payload must be 64 bytes (128 hex characters)");
  }
  return {
    scanPubkey: cleanHex.slice(0, 64),
    spendPubkey: cleanHex.slice(64, 128),
  };
}
