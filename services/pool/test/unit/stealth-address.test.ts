/**
 * Unit Tests - Stealth Address Module
 */

import { describe, it, expect } from 'vitest';
import {
  parseStealthAddress,
  encodeStealthAddress,
  isStealthAddress,
  StealthAddressError,
} from '../../src/stealth/address';

describe('Stealth Address', () => {
  // Test data - valid stealth address components
  const validScanKey = new Uint8Array(32).fill(0x01);
  const validSpendKey = new Uint8Array(32).fill(0x02);

  describe('isStealthAddress', () => {
    it('should return true for qs1 prefix', () => {
      // Create a valid encoded address first
      const encoded = encodeStealthAddress('qs', validScanKey, validSpendKey);
      expect(isStealthAddress(encoded)).toBe(true);
    });

    it('should return true for qstest1 prefix', () => {
      const encoded = encodeStealthAddress('qstest', validScanKey, validSpendKey);
      expect(isStealthAddress(encoded)).toBe(true);
    });

    it('should return false for regular kaspa address', () => {
      expect(isStealthAddress('kaspa:qr123abc')).toBe(false);
    });

    it('should return false for empty string', () => {
      expect(isStealthAddress('')).toBe(false);
    });

    it('should return false for invalid prefix', () => {
      expect(isStealthAddress('btc1invalid')).toBe(false);
    });
  });

  describe('encodeStealthAddress', () => {
    it('should encode mainnet address with qs1 prefix', () => {
      const encoded = encodeStealthAddress('qs', validScanKey, validSpendKey);
      expect(encoded.startsWith('qs1')).toBe(true);
    });

    it('should encode testnet address with qstest1 prefix', () => {
      const encoded = encodeStealthAddress('qstest', validScanKey, validSpendKey);
      expect(encoded.startsWith('qstest1')).toBe(true);
    });

    it('should produce consistent encoding', () => {
      const encoded1 = encodeStealthAddress('qs', validScanKey, validSpendKey);
      const encoded2 = encodeStealthAddress('qs', validScanKey, validSpendKey);
      expect(encoded1).toBe(encoded2);
    });

    it('should throw for invalid scan key size', () => {
      const shortKey = new Uint8Array(16);
      expect(() => encodeStealthAddress('qs', shortKey, validSpendKey)).toThrow(StealthAddressError);
    });

    it('should throw for invalid spend key size', () => {
      const shortKey = new Uint8Array(16);
      expect(() => encodeStealthAddress('qs', validScanKey, shortKey)).toThrow(StealthAddressError);
    });
  });

  describe('parseStealthAddress', () => {
    it('should round-trip encode/decode for mainnet', () => {
      const encoded = encodeStealthAddress('qs', validScanKey, validSpendKey);
      const decoded = parseStealthAddress(encoded);

      expect(decoded.prefix).toBe('qs');
      expect(decoded.scanPubkey).toEqual(validScanKey);
      expect(decoded.spendPubkey).toEqual(validSpendKey);
    });

    it('should round-trip encode/decode for testnet', () => {
      const encoded = encodeStealthAddress('qstest', validScanKey, validSpendKey);
      const decoded = parseStealthAddress(encoded);

      expect(decoded.prefix).toBe('qstest');
      expect(decoded.scanPubkey).toEqual(validScanKey);
      expect(decoded.spendPubkey).toEqual(validSpendKey);
    });

    it('should throw for invalid prefix', () => {
      expect(() => parseStealthAddress('btc1invalid')).toThrow(StealthAddressError);
    });

    it('should throw for truncated address', () => {
      expect(() => parseStealthAddress('qs1')).toThrow(StealthAddressError);
    });

    it('should preserve encoded property in result', () => {
      const encoded = encodeStealthAddress('qs', validScanKey, validSpendKey);
      const decoded = parseStealthAddress(encoded);
      expect(decoded.encoded).toBe(encoded);
    });
  });
});
