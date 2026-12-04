/**
 * E2E REST API Tests
 *
 * Tests /api/v1/* endpoints.
 * Requires running pool instance.
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { E2E_CONFIG, isPoolRunning } from '../setup';

const API_BASE_URL = process.env.POOL_API_URL ?? 'http://localhost:9300/api/v1';

describe('REST API (E2E)', () => {
  let poolAvailable = false;

  beforeAll(async () => {
    poolAvailable = await isPoolRunning();
    if (!poolAvailable) {
      console.log('Skipping API e2e tests - pool not running');
    }
  });

  describe('GET /api/v1/stats', () => {
    it('should return pool statistics', async () => {
      if (!poolAvailable) return;

      const response = await fetch(`${API_BASE_URL}/stats`, {
        signal: AbortSignal.timeout(E2E_CONFIG.requestTimeout),
      });

      expect(response.ok).toBe(true);

      const data = await response.json();

      // Check structure
      expect(data).toHaveProperty('hashrate');
      expect(typeof data.hashrate).toBe('number');

      expect(data).toHaveProperty('connectedMiners');
      expect(typeof data.connectedMiners).toBe('number');

      expect(data).toHaveProperty('blocksFound');
      expect(typeof data.blocksFound).toBe('number');

      expect(data).toHaveProperty('blocksConfirmed');
      expect(typeof data.blocksConfirmed).toBe('number');

      expect(data).toHaveProperty('totalPaid');
      expect(typeof data.totalPaid).toBe('string');

      expect(data).toHaveProperty('nodeConnected');
      expect(typeof data.nodeConnected).toBe('boolean');

      expect(data).toHaveProperty('uptime');
      expect(typeof data.uptime).toBe('number');
    });
  });

  describe('GET /api/v1/miners', () => {
    it('should return miners list', async () => {
      if (!poolAvailable) return;

      const response = await fetch(`${API_BASE_URL}/miners`, {
        signal: AbortSignal.timeout(E2E_CONFIG.requestTimeout),
      });

      expect(response.ok).toBe(true);

      const data = await response.json();

      expect(data).toHaveProperty('miners');
      expect(Array.isArray(data.miners)).toBe(true);

      expect(data).toHaveProperty('total');
      expect(typeof data.total).toBe('number');

      expect(data).toHaveProperty('page');
      expect(data.page).toBe(1);

      expect(data).toHaveProperty('limit');
      expect(typeof data.limit).toBe('number');
    });

    it('should support pagination', async () => {
      if (!poolAvailable) return;

      const response = await fetch(`${API_BASE_URL}/miners?page=1&limit=10`, {
        signal: AbortSignal.timeout(E2E_CONFIG.requestTimeout),
      });

      expect(response.ok).toBe(true);

      const data = await response.json();

      expect(data.page).toBe(1);
      expect(data.limit).toBe(10);
    });

    it('should support filtering by online status', async () => {
      if (!poolAvailable) return;

      const response = await fetch(`${API_BASE_URL}/miners?filter=online`, {
        signal: AbortSignal.timeout(E2E_CONFIG.requestTimeout),
      });

      expect(response.ok).toBe(true);

      const data = await response.json();
      expect(data).toHaveProperty('miners');
    });
  });

  describe('GET /api/v1/miners/:id', () => {
    it('should return 404 for non-existent miner', async () => {
      if (!poolAvailable) return;

      const response = await fetch(`${API_BASE_URL}/miners/non-existent-miner-id`, {
        signal: AbortSignal.timeout(E2E_CONFIG.requestTimeout),
      });

      expect(response.status).toBe(404);

      const data = await response.json();
      expect(data).toHaveProperty('error');
    });
  });

  describe('GET /api/v1/blocks', () => {
    it('should return blocks list', async () => {
      if (!poolAvailable) return;

      const response = await fetch(`${API_BASE_URL}/blocks`, {
        signal: AbortSignal.timeout(E2E_CONFIG.requestTimeout),
      });

      expect(response.ok).toBe(true);

      const data = await response.json();

      expect(data).toHaveProperty('blocks');
      expect(Array.isArray(data.blocks)).toBe(true);

      expect(data).toHaveProperty('total');
      expect(typeof data.total).toBe('number');

      expect(data).toHaveProperty('stats');
      expect(data.stats).toHaveProperty('total');
      expect(data.stats).toHaveProperty('pending');
      expect(data.stats).toHaveProperty('confirmed');
      expect(data.stats).toHaveProperty('orphaned');
    });

    it('should support status filter', async () => {
      if (!poolAvailable) return;

      const response = await fetch(`${API_BASE_URL}/blocks?status=CONFIRMED`, {
        signal: AbortSignal.timeout(E2E_CONFIG.requestTimeout),
      });

      expect(response.ok).toBe(true);

      const data = await response.json();
      expect(data).toHaveProperty('blocks');

      // All blocks should be CONFIRMED
      for (const block of data.blocks) {
        expect(block.status).toBe('CONFIRMED');
      }
    });
  });

  describe('GET /api/v1/payouts', () => {
    it('should return payouts list', async () => {
      if (!poolAvailable) return;

      const response = await fetch(`${API_BASE_URL}/payouts`, {
        signal: AbortSignal.timeout(E2E_CONFIG.requestTimeout),
      });

      expect(response.ok).toBe(true);

      const data = await response.json();

      expect(data).toHaveProperty('payouts');
      expect(Array.isArray(data.payouts)).toBe(true);

      expect(data).toHaveProperty('total');
      expect(typeof data.total).toBe('number');

      expect(data).toHaveProperty('stats');
      expect(data.stats).toHaveProperty('pending');
      expect(data.stats).toHaveProperty('pendingAmount');
      expect(data.stats).toHaveProperty('confirmed');
      expect(data.stats).toHaveProperty('confirmedAmount');
      expect(data.stats).toHaveProperty('failed');
    });

    it('should support type filter', async () => {
      if (!poolAvailable) return;

      const response = await fetch(`${API_BASE_URL}/payouts?type=stealth`, {
        signal: AbortSignal.timeout(E2E_CONFIG.requestTimeout),
      });

      expect(response.ok).toBe(true);

      const data = await response.json();
      expect(data).toHaveProperty('payouts');

      // All payouts should be stealth type
      for (const payout of data.payouts) {
        expect(payout.type).toBe('stealth');
      }
    });
  });

  describe('CORS headers', () => {
    it('should include CORS headers', async () => {
      if (!poolAvailable) return;

      const response = await fetch(`${API_BASE_URL}/stats`, {
        signal: AbortSignal.timeout(E2E_CONFIG.requestTimeout),
      });

      expect(response.headers.get('access-control-allow-origin')).toBe('*');
    });
  });
});
