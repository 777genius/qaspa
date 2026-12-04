/**
 * Unit Tests - parseTimestamp function
 *
 * Regression tests for the timestamp parsing bug where decimal timestamps
 * like "1766957784016" were incorrectly parsed as hex (because they only
 * contain [0-9a-f] characters), resulting in wrong PoW validation.
 */

import { describe, it, expect } from 'vitest';
import { parseTimestamp } from '../../src/stratum/shares';

describe('parseTimestamp', () => {
  const FALLBACK_TIMESTAMP = 1000000000000n;

  describe('Decimal timestamps (most common)', () => {
    it('should parse pure numeric string as decimal', () => {
      // This was the bug: "1766957784016" was parsed as hex = 411669787852822
      const result = parseTimestamp('1766957784016', FALLBACK_TIMESTAMP);
      expect(result).toBe(1766957784016);
    });

    it('should parse typical Kaspa timestamp as decimal', () => {
      const result = parseTimestamp('1703980800000', FALLBACK_TIMESTAMP);
      expect(result).toBe(1703980800000);
    });

    it('should parse small decimal timestamp', () => {
      const result = parseTimestamp('12345', FALLBACK_TIMESTAMP);
      expect(result).toBe(12345);
    });

    it('should parse zero', () => {
      const result = parseTimestamp('0', FALLBACK_TIMESTAMP);
      expect(result).toBe(0);
    });
  });

  describe('Hex timestamps with 0x prefix', () => {
    it('should parse 0x-prefixed hex correctly', () => {
      const result = parseTimestamp('0x1a2b3c', FALLBACK_TIMESTAMP);
      expect(result).toBe(0x1a2b3c); // 1715004
    });

    it('should parse 0x-prefixed large hex', () => {
      const result = parseTimestamp('0x19b7a8c5fb0', FALLBACK_TIMESTAMP);
      expect(result).toBe(0x19b7a8c5fb0); // 1766957784016
    });
  });

  describe('Hex timestamps without prefix (contains a-f)', () => {
    it('should parse hex with letters as hex', () => {
      const result = parseTimestamp('1a2b3c', FALLBACK_TIMESTAMP);
      expect(result).toBe(0x1a2b3c); // 1715004
    });

    it('should parse hex with uppercase letters', () => {
      const result = parseTimestamp('ABCDEF', FALLBACK_TIMESTAMP);
      expect(result).toBe(0xabcdef); // 11259375
    });

    it('should parse mixed case hex', () => {
      const result = parseTimestamp('AbCdEf', FALLBACK_TIMESTAMP);
      expect(result).toBe(0xabcdef);
    });
  });

  describe('Edge cases', () => {
    it('should fallback to job timestamp for empty string', () => {
      const result = parseTimestamp('', FALLBACK_TIMESTAMP);
      expect(result).toBe(Number(FALLBACK_TIMESTAMP));
    });

    it('should fallback to job timestamp for invalid string', () => {
      const result = parseTimestamp('not-a-number', FALLBACK_TIMESTAMP);
      expect(result).toBe(Number(FALLBACK_TIMESTAMP));
    });

    it('should handle string with only zeros', () => {
      const result = parseTimestamp('000000', FALLBACK_TIMESTAMP);
      expect(result).toBe(0);
    });
  });

  describe('Regression: decimal-only digits must NOT be parsed as hex', () => {
    // These are the critical regression tests for the bug we fixed

    it('should NOT parse "1766957784016" as hex (regression)', () => {
      // Bug: parseInt("1766957784016", 16) = 411669787852822 (WRONG!)
      // Fix: parseInt("1766957784016", 10) = 1766957784016 (CORRECT)
      const result = parseTimestamp('1766957784016', FALLBACK_TIMESTAMP);
      expect(result).not.toBe(411669787852822); // This was the bug
      expect(result).toBe(1766957784016); // This is correct
    });

    it('should NOT parse "123456789" as hex (regression)', () => {
      // "123456789" contains only [0-9], should be decimal
      const result = parseTimestamp('123456789', FALLBACK_TIMESTAMP);
      expect(result).toBe(123456789);
      expect(result).not.toBe(0x123456789); // 4886718345
    });

    it('should NOT parse "9999999999999" as hex (regression)', () => {
      const result = parseTimestamp('9999999999999', FALLBACK_TIMESTAMP);
      expect(result).toBe(9999999999999);
    });
  });
});
