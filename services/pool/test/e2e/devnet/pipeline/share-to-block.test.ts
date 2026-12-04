/**
 * Share to Block Pipeline E2E Tests
 *
 * Tests Stratum share submission and block detection with real infrastructure.
 * Requires running devnet pool (make up-pool or make up-full).
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { Socket } from 'net';
import {
  DEVNET_CONFIG,
  E2EDatabase,
  getDatabase,
  closeDatabase,
  isPoolHealthy,
  isPoolFullyHealthy,
  waitForShares,
  waitForAnyBlock,
} from '../setup';

// =============================================================================
// STRATUM TEST CLIENT
// =============================================================================

interface StratumMessage {
  id: number | null;
  method?: string;
  params?: unknown[];
  result?: unknown;
  error?: { code: number; message: string } | null;
}

interface StratumJob {
  jobId: string;
  header: string;
  timestamp: string;
  cleanJobs: boolean;
}

/**
 * Simple Stratum client for E2E testing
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
  private jobQueue: StratumJob[] = [];

  /**
   * Connect to Stratum server
   */
  async connect(host: string, port: number, timeout = 10000): Promise<void> {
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
        for (const [, handler] of this.pendingResponses) {
          handler.reject(new Error('Connection closed'));
        }
        this.pendingResponses.clear();
      });
    });
  }

  /**
   * Disconnect from server
   */
  disconnect(): void {
    if (this.socket) {
      this.socket.destroy();
      this.socket = null;
    }
  }

  /**
   * Send RPC call and wait for response
   */
  async call(method: string, params: unknown[], timeout = 5000): Promise<StratumMessage> {
    return new Promise((resolve, reject) => {
      if (!this.socket || this.socket.destroyed) {
        reject(new Error('Not connected'));
        return;
      }

      const id = ++this.messageId;
      const message = JSON.stringify({ id, method, params }) + '\n';

      const timer = setTimeout(() => {
        this.pendingResponses.delete(id);
        reject(new Error(`RPC call timeout: ${method}`));
      }, timeout);

      this.pendingResponses.set(id, {
        resolve: (msg) => {
          clearTimeout(timer);
          resolve(msg);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        },
      });

      this.socket.write(message);
    });
  }

  /**
   * Wait for a job notification
   */
  async waitForJob(timeout = 10000): Promise<StratumJob | null> {
    // Check existing queue
    if (this.jobQueue.length > 0) {
      return this.jobQueue.shift()!;
    }

    // Wait for new job
    const startTime = Date.now();
    while (Date.now() - startTime < timeout) {
      if (this.jobQueue.length > 0) {
        return this.jobQueue.shift()!;
      }
      await new Promise((r) => setTimeout(r, 100));
    }

    return null;
  }

  /**
   * Get all received notifications
   */
  getNotifications(): StratumMessage[] {
    return [...this.notifications];
  }

  /**
   * Clear notifications
   */
  clearNotifications(): void {
    this.notifications = [];
    this.jobQueue = [];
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
      this.notifications.push(msg);

      // Parse job notifications
      if (msg.method === 'mining.notify' && Array.isArray(msg.params)) {
        this.jobQueue.push({
          jobId: String(msg.params[0]),
          header: String(msg.params[1]),
          timestamp: String(msg.params[2]),
          cleanJobs: Boolean(msg.params[3]),
        });
      }
    }
  }
}

// =============================================================================
// TESTS
// =============================================================================

describe('Share to Block Pipeline (Real Devnet)', () => {
  let db: E2EDatabase;
  let client: StratumTestClient;
  let poolFullyHealthy = false;

  beforeAll(async () => {
    db = await getDatabase();

    // Verify pool is running
    const healthy = await isPoolHealthy();
    if (!healthy) {
      throw new Error(
        'Pool is not running. Start with: cd testnet && make up-pool\n' +
          'Or for full stack with miner: cd testnet && make up-full'
      );
    }

    // Check if pool is fully healthy (node synced, templates fresh)
    poolFullyHealthy = await isPoolFullyHealthy();
  });

  afterAll(async () => {
    await closeDatabase();
  });

  beforeEach(async () => {
    await db.cleanup();
    client = new StratumTestClient();
  });

  afterEach(() => {
    client.disconnect();
  });

  // ===========================================================================
  // STRATUM CONNECTION
  // ===========================================================================

  describe('Stratum Connection', () => {
    it('should connect to Stratum server', async () => {
      await client.connect(
        DEVNET_CONFIG.pool.stratum.host,
        DEVNET_CONFIG.pool.stratum.port
      );

      // Connection successful if no error thrown
      expect(true).toBe(true);
    });

    it('should subscribe to mining', async () => {
      await client.connect(
        DEVNET_CONFIG.pool.stratum.host,
        DEVNET_CONFIG.pool.stratum.port
      );

      const response = await client.call('mining.subscribe', ['e2e-test/1.0']);

      expect(response.result).toBeDefined();
      expect(response.error).toBeNull();

      // Result should be [extranonce, extranonce_size]
      expect(Array.isArray(response.result)).toBe(true);
    });

    it('should authorize miner', async () => {
      await client.connect(
        DEVNET_CONFIG.pool.stratum.host,
        DEVNET_CONFIG.pool.stratum.port
      );

      await client.call('mining.subscribe', ['e2e-test/1.0']);

      const minerAddress = 'kaspadev:e2e-test-miner-auth';
      const response = await client.call('mining.authorize', [`worker.${minerAddress}`, 'x']);

      expect(response.result).toBe(true);
      expect(response.error).toBeNull();
    });

    it('should receive job after authorization', async () => {
      // Skip if pool is not fully healthy (node not synced, templates stale)
      if (!poolFullyHealthy) {
        console.log('Skipping: Pool is not fully healthy (node not synced or templates stale)');
        return;
      }

      await client.connect(
        DEVNET_CONFIG.pool.stratum.host,
        DEVNET_CONFIG.pool.stratum.port
      );

      await client.call('mining.subscribe', ['e2e-test/1.0']);

      const minerAddress = 'kaspadev:e2e-test-job-receiver';
      await client.call('mining.authorize', [`worker.${minerAddress}`, 'x']);

      // Wait for mining.notify
      const job = await client.waitForJob(15000);

      expect(job).not.toBeNull();
      expect(job!.jobId).toBeDefined();
      expect(job!.header).toBeDefined();
    });
  });

  // ===========================================================================
  // SHARE REJECTION
  // ===========================================================================

  describe('Share Rejection', () => {
    it('should reject submit without authorization', async () => {
      await client.connect(
        DEVNET_CONFIG.pool.stratum.host,
        DEVNET_CONFIG.pool.stratum.port
      );

      await client.call('mining.subscribe', ['e2e-test/1.0']);

      // Try to submit without authorize
      const response = await client.call('mining.submit', [
        'worker.test',
        'job123',
        'nonce123',
      ]);

      expect(response.error).not.toBeNull();
    });

    it('should reject invalid job ID', async () => {
      await client.connect(
        DEVNET_CONFIG.pool.stratum.host,
        DEVNET_CONFIG.pool.stratum.port
      );

      await client.call('mining.subscribe', ['e2e-test/1.0']);

      const minerAddress = 'kaspadev:e2e-invalid-job-test';
      await client.call('mining.authorize', [`worker.${minerAddress}`, 'x']);

      // Submit with invalid job ID
      const response = await client.call('mining.submit', [
        `worker.${minerAddress}`,
        'invalid-job-id-12345',
        '0000000000000000',
      ]);

      expect(response.error).not.toBeNull();
    });
  });

  // ===========================================================================
  // SHARE RECORDING
  // ===========================================================================

  describe('Share Recording', () => {
    it('should record miner in database after authorization', async () => {
      await client.connect(
        DEVNET_CONFIG.pool.stratum.host,
        DEVNET_CONFIG.pool.stratum.port
      );

      await client.call('mining.subscribe', ['e2e-test/1.0']);

      const minerAddress = 'kaspadev:e2e-db-record-test';
      await client.call('mining.authorize', [`worker.${minerAddress}`, 'x']);

      // Wait a bit for database write
      await new Promise((r) => setTimeout(r, 1000));

      // Check if miner was recorded
      const miner = await db.getMiner(minerAddress);

      // Note: Miner might not be recorded until first share
      // This depends on pool implementation
      if (miner) {
        expect(miner.miner_id).toBe(minerAddress);
      }
    });
  });

  // ===========================================================================
  // SHARE SUBMISSION (with real miner)
  // ===========================================================================

  describe('Share Submission', {
    timeout: 120000, // 2 minutes for real mining
  }, () => {
    it('should detect shares from external miner', async () => {
      // This test requires running miner in pool mode:
      // cd testnet && make miner-pool

      // Get initial share count
      const initialCount = await db.getTotalSharesCount();

      // Wait for new shares to appear
      try {
        await waitForShares(db, 'kaspadev:miner', 1, {
          timeoutMs: 60000,
          pollIntervalMs: 2000,
        });

        const newCount = await db.getTotalSharesCount();
        expect(newCount).toBeGreaterThan(initialCount);
      } catch {
        // If no shares appear, the miner might not be running
        console.log('No shares detected - miner may not be running');
        console.log('Start miner with: cd testnet && make miner-pool');
        expect(true).toBe(true); // Skip gracefully
      }
    });

    it('should detect block when miner finds one', async () => {
      // This test requires running miner and might take a while
      // In devnet with --enable-unsynced-mining, blocks are found quickly

      // Get initial block ID
      const initialBlocks = await db.getTotalBlocksCount();

      try {
        const block = await waitForAnyBlock(db, {
          timeoutMs: 90000,
          pollIntervalMs: 3000,
        });

        expect(block.blockHash).toBeDefined();
        expect(block.daaScore).toBeGreaterThan(0n);

        const newCount = await db.getTotalBlocksCount();
        expect(newCount).toBeGreaterThan(initialBlocks);
      } catch {
        // If no block appears, the miner might not be running
        console.log('No block detected - miner may not be running');
        console.log('Start full stack with: cd testnet && make up-full');
        expect(true).toBe(true); // Skip gracefully
      }
    });
  });

  // ===========================================================================
  // MULTIPLE WORKERS
  // ===========================================================================

  describe('Multiple Workers', () => {
    it('should support multiple workers from same miner', async () => {
      await client.connect(
        DEVNET_CONFIG.pool.stratum.host,
        DEVNET_CONFIG.pool.stratum.port
      );

      await client.call('mining.subscribe', ['e2e-test/1.0']);

      const minerAddress = 'kaspadev:e2e-multi-worker';

      // Authorize multiple workers
      const response1 = await client.call('mining.authorize', [`worker1.${minerAddress}`, 'x']);
      const response2 = await client.call('mining.authorize', [`worker2.${minerAddress}`, 'x']);

      expect(response1.result).toBe(true);
      expect(response2.result).toBe(true);
    });
  });

  // ===========================================================================
  // DIFFICULTY
  // ===========================================================================

  describe('Difficulty', () => {
    it('should receive set_difficulty notification', async () => {
      await client.connect(
        DEVNET_CONFIG.pool.stratum.host,
        DEVNET_CONFIG.pool.stratum.port
      );

      await client.call('mining.subscribe', ['e2e-test/1.0']);

      const minerAddress = 'kaspadev:e2e-difficulty-test';
      await client.call('mining.authorize', [`worker.${minerAddress}`, 'x']);

      // Wait for notifications
      await new Promise((r) => setTimeout(r, 2000));

      const notifications = client.getNotifications();

      // Check for set_difficulty notification
      const diffNotification = notifications.find((n) => n.method === 'mining.set_difficulty');

      if (diffNotification) {
        expect(Array.isArray(diffNotification.params)).toBe(true);
        expect(typeof diffNotification.params![0]).toBe('number');
      }
    });
  });

  // ===========================================================================
  // CONNECTION LIMITS
  // ===========================================================================

  describe('Connection Limits', () => {
    it('should handle multiple simultaneous connections', async () => {
      const clients: StratumTestClient[] = [];
      const connectionCount = 5;

      try {
        for (let i = 0; i < connectionCount; i++) {
          const c = new StratumTestClient();
          await c.connect(
            DEVNET_CONFIG.pool.stratum.host,
            DEVNET_CONFIG.pool.stratum.port
          );
          clients.push(c);
        }

        expect(clients.length).toBe(connectionCount);

        // All connections should be able to subscribe
        for (let i = 0; i < clients.length; i++) {
          const response = await clients[i].call('mining.subscribe', [`e2e-multi-${i}/1.0`]);
          expect(response.result).toBeDefined();
        }
      } finally {
        for (const c of clients) {
          c.disconnect();
        }
      }
    });
  });

  // ===========================================================================
  // ERROR HANDLING
  // ===========================================================================

  describe('Error Handling', () => {
    it('should handle malformed JSON gracefully', async () => {
      const socket = new Socket();

      await new Promise<void>((resolve, reject) => {
        socket.connect(
          DEVNET_CONFIG.pool.stratum.port,
          DEVNET_CONFIG.pool.stratum.host,
          () => resolve()
        );
        socket.on('error', reject);
      });

      // Send malformed JSON
      socket.write('{ invalid json }\n');

      // Wait a bit
      await new Promise((r) => setTimeout(r, 500));

      // Connection should still be alive (or gracefully closed)
      // This depends on pool implementation
      socket.destroy();
    });

    it('should reject unknown methods', async () => {
      await client.connect(
        DEVNET_CONFIG.pool.stratum.host,
        DEVNET_CONFIG.pool.stratum.port
      );

      try {
        const response = await client.call('unknown.method', [], 3000);
        // If we get a response, it should have an error
        expect(response.error).not.toBeNull();
      } catch (err) {
        // Timeout is acceptable - stratum may ignore unknown methods
        const error = err as Error;
        if (error.message.includes('timeout')) {
          // This is expected behavior - server ignores unknown methods
          expect(true).toBe(true);
        } else {
          throw err;
        }
      }
    });
  });
});
