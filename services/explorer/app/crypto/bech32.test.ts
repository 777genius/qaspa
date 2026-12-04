/**
 * Tests for Qaspa bech32 address decoder.
 *
 * Test vectors generated using the same algorithm as Rust implementation.
 */

import { describe, it, expect } from "vitest";
import { decodeStealthAddress, isValidStealthAddressFormat } from "./bech32";
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { hexToBytes, bytesToHex } from "@noble/hashes/utils.js";

// Helper functions to generate test addresses (matching Rust/Dart implementations)
const CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";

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

function conv8to5(payload: number[]): number[] {
  const padding = payload.length % 5 === 0 ? 0 : 1;
  const result = new Array(Math.floor(payload.length * 8 / 5) + padding).fill(0);
  let currentIdx = 0;
  let buff = 0;
  let bits = 0;

  for (const c of payload) {
    buff = (buff << 8) | (c & 0xff);
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      result[currentIdx] = (buff >> bits) & 0x1f;
      buff &= (1 << bits) - 1;
      currentIdx++;
    }
  }
  if (bits > 0 && currentIdx < result.length) {
    result[currentIdx] = (buff << (5 - bits)) & 0x1f;
  }
  return result;
}

function checksumU5(prefix: string, payloadU5: number[]): number[] {
  const prefixU5 = Array.from(prefix).map(c => c.charCodeAt(0) & 0x1f);
  const values = [...prefixU5, 0, ...payloadU5, 0, 0, 0, 0, 0, 0, 0, 0];
  const check = polymod(values);

  // Convert checksum to 5 bytes then to u5
  const checksumBytes: number[] = [];
  let tmp = check;
  for (let i = 0; i < 5; i++) {
    checksumBytes.unshift(Number(tmp & 0xffn));
    tmp >>= 8n;
  }
  return conv8to5(checksumBytes);
}

function encodeAddress(prefix: string, version: number, payloadBytes: number[]): string {
  const bytes = [version, ...payloadBytes];
  const payloadU5 = conv8to5(bytes);
  const checksumU5Arr = checksumU5(prefix, payloadU5);
  const all = [...payloadU5, ...checksumU5Arr];
  const payload = all.map(v => CHARSET[v]).join("");
  return `${prefix}:${payload}`;
}

describe("decodeStealthAddress", () => {
  it("decodes valid mainnet stealth address (qs:)", () => {
    // Create test address: version=16, payload=64 bytes of 0x07
    const payloadBytes = new Array(64).fill(0x07);
    const address = encodeAddress("qs", 16, payloadBytes);

    const decoded = decodeStealthAddress(address);

    expect(decoded.prefix).toBe("qs");
    expect(decoded.scanPubkey).toBe("07".repeat(32));
    expect(decoded.spendPubkey).toBe("07".repeat(32));
  });

  it("decodes valid testnet stealth address (qstest:)", () => {
    // Create test address: version=16, scan=0x11..., spend=0x22...
    const scanBytes = new Array(32).fill(0x11);
    const spendBytes = new Array(32).fill(0x22);
    const payloadBytes = [...scanBytes, ...spendBytes];
    const address = encodeAddress("qstest", 16, payloadBytes);

    const decoded = decodeStealthAddress(address);

    expect(decoded.prefix).toBe("qstest");
    expect(decoded.scanPubkey).toBe("11".repeat(32));
    expect(decoded.spendPubkey).toBe("22".repeat(32));
  });

  it("decodes address with different scan and spend pubkeys", () => {
    // Realistic case: different keys
    const scanBytes: number[] = [];
    const spendBytes: number[] = [];
    for (let i = 0; i < 32; i++) {
      scanBytes.push(i);
      spendBytes.push(255 - i);
    }
    const payloadBytes = [...scanBytes, ...spendBytes];
    const address = encodeAddress("qs", 16, payloadBytes);

    const decoded = decodeStealthAddress(address);

    expect(decoded.prefix).toBe("qs");
    // Verify scan pubkey bytes
    expect(decoded.scanPubkey.slice(0, 8)).toBe("00010203");
    // Verify spend pubkey bytes
    expect(decoded.spendPubkey.slice(0, 8)).toBe("fffefdfc");
  });

  it("throws on invalid checksum", () => {
    const payloadBytes = new Array(64).fill(0x07);
    const address = encodeAddress("qs", 16, payloadBytes);
    // Corrupt last character
    const corrupted = address.slice(0, -1) + (address.endsWith("q") ? "p" : "q");

    expect(() => decodeStealthAddress(corrupted)).toThrow("Invalid checksum");
  });

  it("throws on invalid bech32 character", () => {
    expect(() => decodeStealthAddress("qs:invalid1with1illegal1chars!")).toThrow("Invalid");
  });

  it("throws on wrong version byte", () => {
    // Version 0 (PubKey) instead of 16 (Stealth)
    const payloadBytes = new Array(64).fill(0x07);
    const address = encodeAddress("qs", 0, payloadBytes);

    expect(() => decodeStealthAddress(address)).toThrow("Invalid version byte");
  });

  it("throws on wrong payload length (too short)", () => {
    // 32 bytes instead of 64
    const payloadBytes = new Array(32).fill(0x07);
    const address = encodeAddress("qs", 16, payloadBytes);

    expect(() => decodeStealthAddress(address)).toThrow("Invalid stealth payload length");
  });

  it("throws on wrong payload length (too long)", () => {
    // 128 bytes instead of 64
    const payloadBytes = new Array(128).fill(0x07);
    const address = encodeAddress("qs", 16, payloadBytes);

    expect(() => decodeStealthAddress(address)).toThrow("Invalid stealth payload length");
  });

  it("throws on non-stealth prefix", () => {
    expect(() => decodeStealthAddress("kaspa:qqqqqqqqqqqqqqqqqq")).toThrow("Invalid stealth prefix");
  });

  it("throws on missing prefix separator", () => {
    expect(() => decodeStealthAddress("qsnocolon")).toThrow("missing prefix separator");
  });

  it("throws on empty payload", () => {
    expect(() => decodeStealthAddress("qs:")).toThrow("too short");
  });
});

describe("decodeStealthAddress with real Rust address", () => {
  it("decodes real address generated by Rust kaspa-stealth", () => {
    // Address generated by: cargo run --example generate_address -p kaspa-stealth
    const realAddress = "qstest:zqq4ppm7pcszntgfzav9y9dpqqnmxak3cmttmye8syhg70psn06jxpm3tuykz2pc6u0fwltqet4583f8u009kqzcctxjz9yak8thktyuq8wy0vfp";
    // Corresponding secrets from Rust output:
    // SCAN_SECRET=0fa69f41ca09c6df7b088d56f516454109a017011a4878ed5e69f6865974db75
    // SPEND_SECRET=306621038972cff650a837f4a872a2fbb401a50eda77b954edd581b7fe52e7b7

    const decoded = decodeStealthAddress(realAddress);

    expect(decoded.prefix).toBe("qstest");
    // Verify pubkeys are 64 hex chars (32 bytes)
    expect(decoded.scanPubkey.length).toBe(64);
    expect(decoded.spendPubkey.length).toBe(64);
    // Verify they're valid hex
    expect(/^[0-9a-f]+$/.test(decoded.scanPubkey)).toBe(true);
    expect(/^[0-9a-f]+$/.test(decoded.spendPubkey)).toBe(true);
  });

  it("decoded pubkeys match computed from secrets (cryptographic verification)", () => {
    const realAddress = "qstest:zqq4ppm7pcszntgfzav9y9dpqqnmxak3cmttmye8syhg70psn06jxpm3tuykz2pc6u0fwltqet4583f8u009kqzcctxjz9yak8thktyuq8wy0vfp";
    const scanSecret = "0fa69f41ca09c6df7b088d56f516454109a017011a4878ed5e69f6865974db75";
    const spendSecret = "306621038972cff650a837f4a872a2fbb401a50eda77b954edd581b7fe52e7b7";

    // Compute pubkeys from secrets: pubkey = secret * G (x-only, 32 bytes)
    const scanPubkeyComputed = bytesToHex(
      secp256k1.getPublicKey(hexToBytes(scanSecret), true).slice(1) // Remove prefix byte
    );
    const spendPubkeyComputed = bytesToHex(
      secp256k1.getPublicKey(hexToBytes(spendSecret), true).slice(1) // Remove prefix byte
    );

    const decoded = decodeStealthAddress(realAddress);

    // These MUST match for the decoder to be correct!
    expect(decoded.scanPubkey).toBe(scanPubkeyComputed);
    expect(decoded.spendPubkey).toBe(spendPubkeyComputed);
  });
});

describe("isValidStealthAddressFormat", () => {
  it("returns true for valid stealth address", () => {
    const payloadBytes = new Array(64).fill(0x07);
    const address = encodeAddress("qs", 16, payloadBytes);

    expect(isValidStealthAddressFormat(address)).toBe(true);
  });

  it("returns false for invalid address", () => {
    expect(isValidStealthAddressFormat("invalid")).toBe(false);
    expect(isValidStealthAddressFormat("qs:badchecksum")).toBe(false);
    expect(isValidStealthAddressFormat("kaspa:qqqq")).toBe(false);
  });
});
