/**
 * Bech32 decoder for Qaspa addresses.
 *
 * Ported from Rust implementation: /crypto/addresses/src/bech32.rs
 * Supports stealth addresses (qs: / qstest:) with version byte 16.
 */

import { bytesToHex } from "@noble/hashes/utils.js";

// Bech32 character set (same as Bitcoin/Kaspa)
const CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";

// Build reverse lookup table dynamically to avoid manual errors
// 100 = invalid character
const REV_CHARSET: number[] = new Array(128).fill(100);
for (let i = 0; i < CHARSET.length; i++) {
  REV_CHARSET[CHARSET.charCodeAt(i)] = i;
}

// Stealth address version byte
const VERSION_STEALTH = 16;

// Valid stealth prefixes
type StealthPrefix = "qs" | "qstest";

export interface DecodedStealthAddress {
  prefix: StealthPrefix;
  scanPubkey: string;   // 64 hex chars (32 bytes)
  spendPubkey: string;  // 64 hex chars (32 bytes)
}

/**
 * Polymod checksum calculation (BCH error detection).
 * https://bch.info/en/specifications
 */
function polymod(values: number[]): bigint {
  let c = 1n;
  for (const d of values) {
    const c0 = c >> 35n;
    c = ((c & 0x07ffffffffn) << 5n) ^ BigInt(d);

    if (c0 & 0x01n) c ^= 0x98f2bc8e61n;
    if (c0 & 0x02n) c ^= 0x79b76d99e2n;
    if (c0 & 0x04n) c ^= 0xf33e5fb3c4n;
    if (c0 & 0x08n) c ^= 0xae2eabe2a8n;
    if (c0 & 0x10n) c ^= 0x1e4f43e470n;
  }
  return c ^ 1n;
}

/**
 * Calculate checksum for payload with prefix.
 */
function calculateChecksum(payload: number[], prefix: string): bigint {
  // Prefix characters masked to 5 bits
  const prefixBits = Array.from(prefix).map(c => c.charCodeAt(0) & 0x1f);

  // Combine: prefix + [0] + payload + [0,0,0,0,0,0,0,0]
  const values = [...prefixBits, 0, ...payload, 0, 0, 0, 0, 0, 0, 0, 0];
  return polymod(values);
}

/**
 * Convert 5-bit array to 8-bit array (ignore right padding).
 */
function conv5to8(payload: number[]): Uint8Array {
  const result = new Uint8Array(Math.floor(payload.length * 5 / 8));
  let currentIdx = 0;
  let buff = 0;
  let bits = 0;

  for (const c of payload) {
    buff = (buff << 5) | c;
    bits += 5;
    while (bits >= 8) {
      bits -= 8;
      result[currentIdx] = (buff >> bits) & 0xff;
      buff &= (1 << bits) - 1;
      currentIdx++;
    }
  }
  return result;
}

/**
 * Convert 8-bit array to 5-bit array (with right padding).
 */
function conv8to5(payload: Uint8Array): number[] {
  const padding = payload.length % 5 === 0 ? 0 : 1;
  const result = new Array(Math.floor(payload.length * 8 / 5) + padding).fill(0);
  let currentIdx = 0;
  let buff = 0;
  let bits = 0;

  for (const c of payload) {
    buff = (buff << 8) | c;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      result[currentIdx] = (buff >> bits) & 0x1f;
      buff &= (1 << bits) - 1;
      currentIdx++;
    }
  }
  if (bits > 0) {
    result[currentIdx] = (buff << (5 - bits)) & 0x1f;
  }
  return result;
}

/**
 * Decode a Qaspa stealth address to extract scan_pubkey and spend_pubkey.
 *
 * @param address - Full stealth address (e.g., "qs:..." or "qstest:...")
 * @returns Decoded address with scanPubkey and spendPubkey as hex strings
 * @throws Error if address is invalid
 */
export function decodeStealthAddress(address: string): DecodedStealthAddress {
  // Parse prefix
  const colonIdx = address.indexOf(":");
  if (colonIdx === -1) {
    throw new Error("Invalid address: missing prefix separator ':'");
  }

  const prefix = address.slice(0, colonIdx);
  const payloadStr = address.slice(colonIdx + 1);

  // Validate prefix
  if (prefix !== "qs" && prefix !== "qstest") {
    throw new Error(`Invalid stealth prefix: ${prefix}. Expected 'qs' or 'qstest'`);
  }

  // Convert bech32 characters to 5-bit values
  const addressU5: number[] = [];
  for (const char of payloadStr) {
    const code = char.charCodeAt(0);
    if (code >= REV_CHARSET.length) {
      throw new Error(`Invalid character in address: '${char}'`);
    }
    const value = REV_CHARSET[code];
    if (value === 100) {
      throw new Error(`Invalid bech32 character: '${char}'`);
    }
    addressU5.push(value);
  }

  // Need at least 8 characters for checksum
  if (addressU5.length < 8) {
    throw new Error("Address payload too short");
  }

  // Split payload and checksum (last 8 u5 values = 40 bits = 5 bytes checksum)
  const payloadSplitIdx = addressU5.length - 8;
  const payloadU5 = addressU5.slice(0, payloadSplitIdx);
  const checksumU5 = addressU5.slice(payloadSplitIdx);

  // Convert checksum to number
  const checksumBytes = conv5to8(checksumU5);
  // Pad to 8 bytes for BigInt conversion
  const checksumPadded = new Uint8Array(8);
  checksumPadded.set(checksumBytes, 8 - checksumBytes.length);
  const checksumValue = new DataView(checksumPadded.buffer).getBigUint64(0);

  // Verify checksum
  const expectedChecksum = calculateChecksum(payloadU5, prefix);
  if (expectedChecksum !== checksumValue) {
    throw new Error("Invalid checksum");
  }

  // Convert payload to bytes
  const payloadU8 = conv5to8(payloadU5);
  if (payloadU8.length === 0) {
    throw new Error("Empty payload");
  }

  // Extract version byte
  const versionByte = payloadU8[0];
  if (versionByte !== VERSION_STEALTH) {
    throw new Error(`Invalid version byte: ${versionByte}. Expected ${VERSION_STEALTH} for stealth addresses`);
  }

  // Extract stealth payload (64 bytes: 32 scan + 32 spend)
  const stealthPayload = payloadU8.slice(1);
  if (stealthPayload.length !== 64) {
    throw new Error(`Invalid stealth payload length: ${stealthPayload.length}. Expected 64 bytes`);
  }

  // Verify canonical encoding
  const canonicalBytes = new Uint8Array(1 + stealthPayload.length);
  canonicalBytes[0] = versionByte;
  canonicalBytes.set(stealthPayload, 1);
  const canonicalU5 = conv8to5(canonicalBytes);

  if (canonicalU5.length !== payloadU5.length) {
    throw new Error("Non-canonical encoding: length mismatch");
  }
  for (let i = 0; i < canonicalU5.length; i++) {
    if (canonicalU5[i] !== payloadU5[i]) {
      throw new Error("Non-canonical encoding: padding mismatch");
    }
  }

  // Split into scan_pubkey and spend_pubkey
  const scanPubkey = bytesToHex(stealthPayload.slice(0, 32));
  const spendPubkey = bytesToHex(stealthPayload.slice(32, 64));

  return {
    prefix: prefix as StealthPrefix,
    scanPubkey,
    spendPubkey,
  };
}

/**
 * Check if a string is a valid stealth address format.
 */
export function isValidStealthAddressFormat(address: string): boolean {
  try {
    decodeStealthAddress(address);
    return true;
  } catch {
    return false;
  }
}
