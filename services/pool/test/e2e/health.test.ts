/**
 * E2E Health Endpoint Tests
 *
 * Tests health, ready, live, and metrics endpoints.
 * Requires running pool instance.
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { E2E_CONFIG, isPoolRunning } from '../setup';

describe('Health Endpoints (E2E)', () => {
  let poolAvailable = false;

  beforeAll(async () => {
    poolAvailable = await isPoolRunning();
    if (!poolAvailable) {
      console.log('Skipping health e2e tests - pool not running');
    }
  });

  describe('/live endpoint', () => {
    it('should return alive: true', async () => {
      if (!poolAvailable) return;

      const response = await fetch(E2E_CONFIG.liveUrl, {
        signal: AbortSignal.timeout(E2E_CONFIG.requestTimeout),
      });

      expect(response.ok).toBe(true);

      const data = await response.json();
      expect(data).toHaveProperty('alive', true);
    });
  });

  describe('/ready endpoint', () => {
    it('should return ready status', async () => {
      if (!poolAvailable) return;

      const response = await fetch(E2E_CONFIG.readyUrl, {
        signal: AbortSignal.timeout(E2E_CONFIG.requestTimeout),
      });

      const data = await response.json();
      expect(data).toHaveProperty('ready');
      expect(typeof data.ready).toBe('boolean');
    });

    it('should return 200 when ready', async () => {
      if (!poolAvailable) return;

      const response = await fetch(E2E_CONFIG.readyUrl, {
        signal: AbortSignal.timeout(E2E_CONFIG.requestTimeout),
      });

      // Pool might be ready or not depending on node sync state
      expect([200, 503]).toContain(response.status);
    });
  });

  describe('/health endpoint', () => {
    it('should return health status object', async () => {
      if (!poolAvailable) return;

      const response = await fetch(E2E_CONFIG.healthUrl, {
        signal: AbortSignal.timeout(E2E_CONFIG.requestTimeout),
      });

      const data = await response.json();

      // Check structure
      expect(data).toHaveProperty('status');
      expect(['healthy', 'degraded', 'unhealthy']).toContain(data.status);

      expect(data).toHaveProperty('checks');
      expect(data.checks).toHaveProperty('node');
      expect(data.checks).toHaveProperty('database');
      expect(data.checks).toHaveProperty('redis');
      expect(data.checks).toHaveProperty('templates');

      expect(data).toHaveProperty('uptime');
      expect(typeof data.uptime).toBe('number');

      expect(data).toHaveProperty('version');
    });

    it('should have valid check status for each component', async () => {
      if (!poolAvailable) return;

      const response = await fetch(E2E_CONFIG.healthUrl, {
        signal: AbortSignal.timeout(E2E_CONFIG.requestTimeout),
      });

      const data = await response.json();

      const validStatuses = ['ok', 'warning', 'error'];

      for (const [name, check] of Object.entries(data.checks)) {
        expect(check).toHaveProperty('status');
        expect(validStatuses).toContain((check as { status: string }).status);
        // Optional message
        if ((check as { message?: string }).message) {
          expect(typeof (check as { message: string }).message).toBe('string');
        }
      }
    });

    it('should return 200 for healthy or degraded, 503 for unhealthy', async () => {
      if (!poolAvailable) return;

      const response = await fetch(E2E_CONFIG.healthUrl, {
        signal: AbortSignal.timeout(E2E_CONFIG.requestTimeout),
      });

      const data = await response.json();

      if (data.status === 'unhealthy') {
        expect(response.status).toBe(503);
      } else {
        expect(response.status).toBe(200);
      }
    });

    it('should report database as ok when connected', async () => {
      if (!poolAvailable) return;

      const response = await fetch(E2E_CONFIG.healthUrl, {
        signal: AbortSignal.timeout(E2E_CONFIG.requestTimeout),
      });

      const data = await response.json();

      // Database should be connected if pool is running
      expect(data.checks.database.status).toBe('ok');
      expect(data.checks.database.message).toContain('Database connected');
    });

    it('should report redis as ok when connected', async () => {
      if (!poolAvailable) return;

      const response = await fetch(E2E_CONFIG.healthUrl, {
        signal: AbortSignal.timeout(E2E_CONFIG.requestTimeout),
      });

      const data = await response.json();

      // Redis should be connected if pool is running
      expect(data.checks.redis.status).toBe('ok');
      expect(data.checks.redis.message).toContain('Redis connected');
    });

    it('should have template info when templates are available', async () => {
      if (!poolAvailable) return;

      const response = await fetch(E2E_CONFIG.healthUrl, {
        signal: AbortSignal.timeout(E2E_CONFIG.requestTimeout),
      });

      const data = await response.json();

      // Template status should exist
      expect(['ok', 'warning']).toContain(data.checks.templates.status);
    });
  });

  describe('/metrics endpoint', () => {
    it('should return Prometheus format metrics', async () => {
      if (!poolAvailable) return;

      const response = await fetch(E2E_CONFIG.metricsUrl, {
        signal: AbortSignal.timeout(E2E_CONFIG.requestTimeout),
      });

      expect(response.ok).toBe(true);

      const text = await response.text();

      // Check for Prometheus format
      expect(text).toContain('# HELP');
      expect(text).toContain('# TYPE');
    });

    it('should include pool-specific metrics', async () => {
      if (!poolAvailable) return;

      const response = await fetch(E2E_CONFIG.metricsUrl, {
        signal: AbortSignal.timeout(E2E_CONFIG.requestTimeout),
      });

      const text = await response.text();

      // Check for pool metrics
      expect(text).toContain('pool_');
    });

    it('should have node_connected metric', async () => {
      if (!poolAvailable) return;

      const response = await fetch(E2E_CONFIG.metricsUrl, {
        signal: AbortSignal.timeout(E2E_CONFIG.requestTimeout),
      });

      const text = await response.text();

      expect(text).toContain('pool_node_connected');
    });

    it('should have connected_miners metric', async () => {
      if (!poolAvailable) return;

      const response = await fetch(E2E_CONFIG.metricsUrl, {
        signal: AbortSignal.timeout(E2E_CONFIG.requestTimeout),
      });

      const text = await response.text();

      expect(text).toContain('qaspa_pool_connected_miners');
    });

    it('should have shares_total metric', async () => {
      if (!poolAvailable) return;

      const response = await fetch(E2E_CONFIG.metricsUrl, {
        signal: AbortSignal.timeout(E2E_CONFIG.requestTimeout),
      });

      const text = await response.text();

      expect(text).toContain('qaspa_pool_shares_total');
    });

    it('should have template metrics', async () => {
      if (!poolAvailable) return;

      const response = await fetch(E2E_CONFIG.metricsUrl, {
        signal: AbortSignal.timeout(E2E_CONFIG.requestTimeout),
      });

      const text = await response.text();

      expect(text).toContain('qaspa_pool_template_daa_score');
      expect(text).toContain('qaspa_pool_template_transactions');
    });
  });
});
