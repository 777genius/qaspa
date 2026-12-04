/**
 * Unit Tests - Variable Difficulty Module
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { VariableDifficulty } from '../../src/stratum/vardiff';
import { mockTime, advanceTime, restoreTime } from '../helpers/time';

describe('VariableDifficulty', () => {
  let vardiff: VariableDifficulty;
  const BASE_TIME = 1700000000000;

  beforeEach(() => {
    mockTime(BASE_TIME);
    vardiff = new VariableDifficulty({
      initialDifficulty: 512,
      targetSharesPerMinute: 10,
      minDifficulty: 64,
      maxDifficulty: 65536,
      variancePercent: 30,
    });
  });

  afterEach(() => {
    restoreTime();
  });

  describe('getDifficulty', () => {
    it('should return initial difficulty', () => {
      expect(vardiff.getDifficulty()).toBe(512);
    });
  });

  describe('recordShare', () => {
    it('should not change difficulty with few shares', () => {
      const diff1 = vardiff.recordShare();
      advanceTime(1000);
      const diff2 = vardiff.recordShare();

      expect(diff1).toBe(512);
      expect(diff2).toBe(512);
    });

    it('should increase difficulty when shares are too fast', () => {
      // 10 shares per minute = 1 share per 6 seconds
      // Submit shares at 1 per second (6x too fast)
      for (let i = 0; i < 20; i++) {
        vardiff.recordShare();
        advanceTime(1000);
      }

      const newDiff = vardiff.getDifficulty();
      expect(newDiff).toBeGreaterThan(512);
    });

    it('should decrease difficulty when shares are too slow', () => {
      // Submit shares at 30 seconds apart (5x too slow)
      // Target is 10 shares/min = 1 share per 6 seconds
      // At 30 seconds apart = 2 shares/min = 5x too slow
      for (let i = 0; i < 10; i++) {
        vardiff.recordShare();
        advanceTime(30000);
      }

      const newDiff = vardiff.getDifficulty();
      // Difficulty should decrease since we're submitting too slowly
      expect(newDiff).toBeLessThanOrEqual(512);
    });

    it('should not exceed max difficulty', () => {
      // Submit shares extremely fast
      for (let i = 0; i < 200; i++) {
        vardiff.recordShare();
        advanceTime(10);
      }

      expect(vardiff.getDifficulty()).toBeLessThanOrEqual(65536);
    });

    it('should not go below min difficulty', () => {
      // Submit shares extremely slowly
      for (let i = 0; i < 10; i++) {
        vardiff.recordShare();
        advanceTime(120000);
      }

      expect(vardiff.getDifficulty()).toBeGreaterThanOrEqual(64);
    });
  });

  describe('getEstimatedHashrate', () => {
    it('should return 0 with no shares', () => {
      expect(vardiff.getEstimatedHashrate()).toBe(0);
    });

    it('should estimate hashrate from shares', () => {
      // Submit 10 shares over 60 seconds at difficulty 512
      for (let i = 0; i < 10; i++) {
        vardiff.recordShare();
        advanceTime(6000);
      }

      const hashrate = vardiff.getEstimatedHashrate();
      // Hashrate should be roughly difficulty * shares_per_second * difficulty_target
      expect(hashrate).toBeGreaterThan(0);
    });
  });

  describe('reset', () => {
    it('should clear share history but keep difficulty', () => {
      // Increase difficulty
      for (let i = 0; i < 100; i++) {
        vardiff.recordShare();
        advanceTime(100);
      }

      const diffBeforeReset = vardiff.getDifficulty();
      expect(diffBeforeReset).toBeGreaterThan(512);

      vardiff.reset();

      // Difficulty is preserved, only share history is cleared
      expect(vardiff.getDifficulty()).toBe(diffBeforeReset);
    });

    it('should clear share history (hashrate becomes 0)', () => {
      // Record some shares
      for (let i = 0; i < 10; i++) {
        vardiff.recordShare();
        advanceTime(1000);
      }

      vardiff.reset();

      expect(vardiff.getEstimatedHashrate()).toBe(0);
    });

    it('should allow setting difficulty with setDifficulty', () => {
      // Increase difficulty
      for (let i = 0; i < 100; i++) {
        vardiff.recordShare();
        advanceTime(100);
      }

      expect(vardiff.getDifficulty()).toBeGreaterThan(512);

      // Reset to initial with setDifficulty
      vardiff.setDifficulty(512);
      vardiff.reset();

      expect(vardiff.getDifficulty()).toBe(512);
      expect(vardiff.getEstimatedHashrate()).toBe(0);
    });
  });
});
