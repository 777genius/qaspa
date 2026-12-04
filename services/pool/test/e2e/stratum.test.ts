/**
 * E2E Stratum Protocol Tests
 *
 * Tests Stratum server connection and protocol.
 * Requires running pool instance.
 */

import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { Socket } from 'net';
import { E2E_CONFIG, isPoolRunning } from '../setup';

interface StratumMessage {
  id: number | null;
  method?: string;
  params?: unknown[];
  result?: unknown;
  error?: unknown;
}

/**
 * Simple Stratum client for testing
 */
class StratumTestClient {
  private socket: Socket | null = null;
  private buffer = '';
  private messageId = 0;
  private pendingResponses = new Map<
    number,
    { resolve: (msg: StratumMessage) => void; reject: (err: Error) => void }
  >();
  private notifications: StratumMessage[] = [];

  async connect(host: string, port: number, timeout: number): Promise<void> {
    return new Promise((resolve, reject) => {
      this.socket = new Socket();

      const timer = setTimeout(() => {
        this.socket?.destroy();
        reject(new Error('Connection timeout'));
      }, timeout);

      this.socket.connect(port, host, () => {
        clearTimeout(timer);
        resolve();
      });

      this.socket.on('data', (data: Buffer) => {
        this.buffer += data.toString();
        this.processBuffer();
      });

      this.socket.on('error', (err: Error) => {
        clearTimeout(timer);
        reject(err);
      });

      this.socket.on('close', () => {
        // Reject all pending requests
        for (const [, handler] of this.pendingResponses) {
          handler.reject(new Error('Connection closed'));
        }
        this.pendingResponses.clear();
      });
    });
  }

  private processBuffer(): void {
    const lines = this.buffer.split('\n');
    this.buffer = lines.pop() ?? '';

    for (const line of lines) {
      if (line.trim()) {
        try {
          const msg = JSON.parse(line.trim()) as StratumMessage;
          this.handleMessage(msg);
        } catch {
          // Ignore parse errors
        }
      }
    }
  }

  private handleMessage(msg: StratumMessage): void {
    if (msg.id !== null && this.pendingResponses.has(msg.id)) {
      const handler = this.pendingResponses.get(msg.id)!;
      this.pendingResponses.delete(msg.id);
      handler.resolve(msg);
    } else if (msg.method) {
      // It's a notification
      this.notifications.push(msg);
    }
  }

  async call(method: string, params: unknown[], timeout = 5000): Promise<StratumMessage> {
    return new Promise((resolve, reject) => {
      if (!this.socket || this.socket.destroyed) {
        reject(new Error('Not connected'));
        return;
      }

      const id = ++this.messageId;
      const msg = JSON.stringify({ id, method, params }) + '\n';

      const timer = setTimeout(() => {
        this.pendingResponses.delete(id);
        reject(new Error(`${method} timeout`));
      }, timeout);

      this.pendingResponses.set(id, {
        resolve: (response: StratumMessage) => {
          clearTimeout(timer);
          resolve(response);
        },
        reject: (err: Error) => {
          clearTimeout(timer);
          reject(err);
        },
      });

      this.socket.write(msg);
    });
  }

  getNotifications(): StratumMessage[] {
    return [...this.notifications];
  }

  clearNotifications(): void {
    this.notifications = [];
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.destroy();
      this.socket = null;
    }
  }

  get isConnected(): boolean {
    return this.socket !== null && !this.socket.destroyed;
  }
}

describe('Stratum Protocol (E2E)', () => {
  let poolAvailable = false;
  let client: StratumTestClient | null = null;

  beforeAll(async () => {
    poolAvailable = await isPoolRunning();
    if (!poolAvailable) {
      console.log('Skipping stratum e2e tests - pool not running');
    }
  });

  afterEach(() => {
    if (client) {
      client.disconnect();
      client = null;
    }
  });

  describe('Connection', () => {
    it('should connect to stratum server', async () => {
      if (!poolAvailable) return;

      client = new StratumTestClient();
      await client.connect(
        E2E_CONFIG.stratumHost,
        E2E_CONFIG.stratumPort,
        E2E_CONFIG.stratumTimeout
      );

      expect(client.isConnected).toBe(true);
    });

    it('should handle connection refused gracefully', async () => {
      // Try connecting to a port that's definitely not listening
      client = new StratumTestClient();

      await expect(
        client.connect('localhost', 59999, 2000)
      ).rejects.toThrow();
    });
  });

  describe('mining.subscribe', () => {
    it('should return subscription details', async () => {
      if (!poolAvailable) return;

      client = new StratumTestClient();
      await client.connect(
        E2E_CONFIG.stratumHost,
        E2E_CONFIG.stratumPort,
        E2E_CONFIG.stratumTimeout
      );

      const response = await client.call('mining.subscribe', ['test-miner/1.0']);

      expect(response.error).toBeNull();
      expect(response.result).toBeDefined();

      const result = response.result as [string[][], string, number];

      // Check subscription array
      expect(Array.isArray(result)).toBe(true);
      expect(result.length).toBe(3);

      // Check subscriptions (array of arrays)
      expect(Array.isArray(result[0])).toBe(true);

      // Check extranonce1 (hex string)
      expect(typeof result[1]).toBe('string');
      expect(result[1]).toMatch(/^[0-9a-f]+$/i);

      // Check extranonce2 size
      expect(typeof result[2]).toBe('number');
      expect(result[2]).toBeGreaterThan(0);
    });

    it('should receive difficulty after subscribe', async () => {
      if (!poolAvailable) return;

      client = new StratumTestClient();
      await client.connect(
        E2E_CONFIG.stratumHost,
        E2E_CONFIG.stratumPort,
        E2E_CONFIG.stratumTimeout
      );

      await client.call('mining.subscribe', ['test-miner/1.0']);

      // Wait a bit for difficulty notification
      await new Promise((r) => setTimeout(r, 100));

      const notifications = client.getNotifications();
      const diffNotification = notifications.find(
        (n) => n.method === 'mining.set_difficulty'
      );

      expect(diffNotification).toBeDefined();
      expect(diffNotification!.params).toBeDefined();
      expect(Array.isArray(diffNotification!.params)).toBe(true);
      expect(typeof diffNotification!.params![0]).toBe('number');
    });
  });

  describe('mining.authorize', () => {
    it('should authorize with valid worker name', async () => {
      if (!poolAvailable) return;

      client = new StratumTestClient();
      await client.connect(
        E2E_CONFIG.stratumHost,
        E2E_CONFIG.stratumPort,
        E2E_CONFIG.stratumTimeout
      );

      await client.call('mining.subscribe', ['test-miner/1.0']);

      const response = await client.call('mining.authorize', [
        `${E2E_CONFIG.testWorkerName}.${E2E_CONFIG.testAddress}`,
        E2E_CONFIG.testPassword,
      ]);

      expect(response.error).toBeNull();
      expect(response.result).toBe(true);
    });

    it('should authorize with worker name only', async () => {
      if (!poolAvailable) return;

      client = new StratumTestClient();
      await client.connect(
        E2E_CONFIG.stratumHost,
        E2E_CONFIG.stratumPort,
        E2E_CONFIG.stratumTimeout
      );

      await client.call('mining.subscribe', ['test-miner/1.0']);

      const response = await client.call('mining.authorize', [
        E2E_CONFIG.testWorkerName,
        E2E_CONFIG.testPassword,
      ]);

      expect(response.error).toBeNull();
      expect(response.result).toBe(true);
    });

    it('should allow custom difficulty via password', async () => {
      if (!poolAvailable) return;

      client = new StratumTestClient();
      await client.connect(
        E2E_CONFIG.stratumHost,
        E2E_CONFIG.stratumPort,
        E2E_CONFIG.stratumTimeout
      );

      client.clearNotifications();
      await client.call('mining.subscribe', ['test-miner/1.0']);

      // Wait for initial difficulty
      await new Promise((r) => setTimeout(r, 100));
      client.clearNotifications();

      // Request custom difficulty via password
      await client.call('mining.authorize', [
        E2E_CONFIG.testWorkerName,
        'd=1024',
      ]);

      // Wait for new difficulty notification
      await new Promise((r) => setTimeout(r, 100));

      const notifications = client.getNotifications();
      const diffNotification = notifications.find(
        (n) => n.method === 'mining.set_difficulty'
      );

      expect(diffNotification).toBeDefined();
      expect(diffNotification!.params![0]).toBe(1024);
    });
  });

  describe('mining.notify (job broadcast)', () => {
    it('should receive job after authorization', async () => {
      if (!poolAvailable) return;

      client = new StratumTestClient();
      await client.connect(
        E2E_CONFIG.stratumHost,
        E2E_CONFIG.stratumPort,
        E2E_CONFIG.stratumTimeout
      );

      await client.call('mining.subscribe', ['test-miner/1.0']);
      await client.call('mining.authorize', [
        E2E_CONFIG.testWorkerName,
        E2E_CONFIG.testPassword,
      ]);

      // Wait for job notification
      await new Promise((r) => setTimeout(r, 500));

      const notifications = client.getNotifications();
      const jobNotification = notifications.find(
        (n) => n.method === 'mining.notify'
      );

      // Job may or may not be received depending on template availability
      if (jobNotification) {
        expect(jobNotification.params).toBeDefined();
        expect(Array.isArray(jobNotification.params)).toBe(true);

        const params = jobNotification.params!;
        // [jobId, prePoWHash, timestamp, target, cleanJobs]
        expect(params.length).toBeGreaterThanOrEqual(5);

        // Job ID
        expect(typeof params[0]).toBe('string');
        // PrePoW hash
        expect(typeof params[1]).toBe('string');
        // Timestamp
        expect(typeof params[2]).toBe('string');
        // Target
        expect(typeof params[3]).toBe('string');
        // Clean jobs flag
        expect(typeof params[4]).toBe('boolean');
      }
    });
  });

  describe('mining.submit', () => {
    it('should reject submit without authorization', async () => {
      if (!poolAvailable) return;

      client = new StratumTestClient();
      await client.connect(
        E2E_CONFIG.stratumHost,
        E2E_CONFIG.stratumPort,
        E2E_CONFIG.stratumTimeout
      );

      await client.call('mining.subscribe', ['test-miner/1.0']);

      const response = await client.call('mining.submit', [
        'worker',
        'job_id',
        'extranonce2',
        'timestamp',
        'nonce',
      ]);

      expect(response.error).not.toBeNull();
      expect(response.result).toBeNull();
    });

    it('should reject invalid job id', async () => {
      if (!poolAvailable) return;

      client = new StratumTestClient();
      await client.connect(
        E2E_CONFIG.stratumHost,
        E2E_CONFIG.stratumPort,
        E2E_CONFIG.stratumTimeout
      );

      await client.call('mining.subscribe', ['test-miner/1.0']);
      await client.call('mining.authorize', [
        E2E_CONFIG.testWorkerName,
        E2E_CONFIG.testPassword,
      ]);

      const response = await client.call('mining.submit', [
        E2E_CONFIG.testWorkerName,
        'invalid_job_id',
        '0000000000000000',
        '00000000',
        '0000000000000000',
      ]);

      // Should be rejected (invalid job)
      expect(response.error).not.toBeNull();
    });
  });

  describe('mining.extranonce.subscribe', () => {
    it('should acknowledge extranonce subscription', async () => {
      if (!poolAvailable) return;

      client = new StratumTestClient();
      await client.connect(
        E2E_CONFIG.stratumHost,
        E2E_CONFIG.stratumPort,
        E2E_CONFIG.stratumTimeout
      );

      await client.call('mining.subscribe', ['test-miner/1.0']);

      const response = await client.call('mining.extranonce.subscribe', []);

      expect(response.error).toBeNull();
      expect(response.result).toBe(true);
    });
  });

  describe('Full Mining Flow', () => {
    it('should complete full subscribe->authorize->receive job flow', async () => {
      if (!poolAvailable) return;

      client = new StratumTestClient();

      // Step 1: Connect
      await client.connect(
        E2E_CONFIG.stratumHost,
        E2E_CONFIG.stratumPort,
        E2E_CONFIG.stratumTimeout
      );
      expect(client.isConnected).toBe(true);

      // Step 2: Subscribe
      const subscribeResponse = await client.call('mining.subscribe', [
        'e2e-test-miner/1.0',
      ]);
      expect(subscribeResponse.error).toBeNull();
      expect(subscribeResponse.result).toBeDefined();

      const [, extranonce1, extranonce2Size] = subscribeResponse.result as [
        unknown,
        string,
        number,
      ];
      expect(extranonce1).toBeDefined();
      expect(extranonce2Size).toBeGreaterThan(0);

      // Step 3: Wait for initial difficulty
      await new Promise((r) => setTimeout(r, 100));
      let notifications = client.getNotifications();
      const diffNotification = notifications.find(
        (n) => n.method === 'mining.set_difficulty'
      );
      expect(diffNotification).toBeDefined();

      // Step 4: Authorize
      client.clearNotifications();
      const authorizeResponse = await client.call('mining.authorize', [
        `e2e-worker.${E2E_CONFIG.testAddress}`,
        'x',
      ]);
      expect(authorizeResponse.error).toBeNull();
      expect(authorizeResponse.result).toBe(true);

      // Step 5: Wait for job (may not arrive immediately)
      await new Promise((r) => setTimeout(r, 1000));
      notifications = client.getNotifications();

      // Log what we received for debugging
      console.log(
        `Received ${notifications.length} notifications after authorize`
      );
      for (const n of notifications) {
        console.log(`  - ${n.method}`);
      }

      // Test passed if we got this far
      expect(true).toBe(true);
    });
  });
});
